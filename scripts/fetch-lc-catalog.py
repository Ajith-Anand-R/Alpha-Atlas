#!/usr/bin/env python3
"""Fetch the entire public LeetCode problem set via GraphQL and store it
compressed (gzip) inside an indexed SQLite database + standalone .json.gz archive
for deployment to Alpha Cloud.
"""

from __future__ import annotations

import concurrent.futures
import gzip
import html
import json
import os
import re
import sqlite3
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

LC_URL = "https://leetcode.com/graphql"
BATCH_SIZE = 50
MAX_WORKERS = 4
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

QUERY = """
query all($limit: Int, $skip: Int) {
  questionList(categorySlug: "", limit: $limit, skip: $skip, filters: {}) {
    totalNum
    data {
      questionId
      questionFrontendId
      title
      titleSlug
      difficulty
      isPaidOnly
      likes
      dislikes
      topicTags { name }
      stats
      hints
      sampleTestCase
      exampleTestcaseList
      metaData
      content
      codeSnippets { langSlug code }
    }
  }
}
"""

TAG_RE = re.compile(r"<[^>]+>")


def strip_html_tags(text: str) -> str:
    return html.unescape(TAG_RE.sub("", text))


def extract_expected_outputs(content_html: str) -> list[str]:
    if not content_html:
        return []
    results: list[str] = []
    lower = content_html.lower()
    search_from = 0
    markers = (
        "<strong>explanation",
        "<b>explanation",
        "explanation:",
        "<br",
        "</pre>",
        "</p>",
        "\n",
    )
    while True:
        idx = lower.find("output:", search_from)
        if idx == -1:
            break
        start = idx + len("output:")
        rest_orig = content_html[start:]
        rest_lower = lower[start:]
        end = len(rest_orig)
        for marker in markers:
            pos = rest_lower.find(marker)
            if pos == -1:
                continue
            if marker == "\n":
                candidate = strip_html_tags(rest_orig[:pos]).strip()
                if not candidate:
                    continue
            if pos < end:
                end = pos
        val = strip_html_tags(rest_orig[:end]).strip()
        if val:
            results.append(val)
        search_from = start + max(end, 1)
    return results


def parse_meta_data(meta_raw: str) -> tuple[str, list[dict[str, str]], str, int | None]:
    try:
        val = json.loads(meta_raw or "{}")
    except Exception:
        return "", [], "", None
    method_name = str(val.get("name") or "")
    params = []
    for p in val.get("params") or []:
        name = p.get("name")
        ptype = p.get("type")
        if name and ptype:
            params.append({"name": str(name), "type": str(ptype)})
    ret = val.get("return") or {}
    return_type = str(ret.get("type") or "")
    output_obj = val.get("output") or {}
    output_idx = output_obj.get("paramindex")
    if isinstance(output_idx, int):
        output_param_index: int | None = output_idx
    else:
        output_param_index = None
    return method_name, params, return_type, output_param_index


def normalize_problem(q: dict) -> dict:
    stats_raw = q.get("stats") or "{}"
    try:
        stats = json.loads(stats_raw)
    except Exception:
        stats = {}

    java_code = "class Solution {\n    // Premium or unsupported starter snippet\n}"
    for snip in q.get("codeSnippets") or []:
        if snip.get("langSlug") == "java" and snip.get("code"):
            java_code = snip["code"]
            break

    sample_tc = q.get("sampleTestCase") or ""
    example_tcs = list(q.get("exampleTestcaseList") or [])
    if not example_tcs and sample_tc:
        example_tcs = [sample_tc]

    content_html = q.get("content") or ""
    expected_outputs = extract_expected_outputs(content_html)
    meta_raw = q.get("metaData") or "{}"
    method_name, params, return_type, output_param_index = parse_meta_data(meta_raw)

    return {
        "question_id": str(q.get("questionId") or ""),
        "question_frontend_id": str(q.get("questionFrontendId") or ""),
        "title": str(q.get("title") or ""),
        "title_slug": str(q.get("titleSlug") or ""),
        "difficulty": str(q.get("difficulty") or "Medium"),
        "is_paid_only": bool(q.get("isPaidOnly")),
        "likes": int(q.get("likes") or 0),
        "dislikes": int(q.get("dislikes") or 0),
        "ac_rate": str(stats.get("acRate") or "—"),
        "total_accepted": str(stats.get("totalAccepted") or "—"),
        "total_submission": str(stats.get("totalSubmission") or "—"),
        "topic_tags": [str(t.get("name")) for t in (q.get("topicTags") or []) if t.get("name")],
        "hints": [str(h) for h in (q.get("hints") or []) if h],
        "content_html": content_html,
        "java_code": java_code,
        "sample_testcase": sample_tc,
        "example_testcases": example_tcs,
        "expected_outputs": expected_outputs,
        "meta_data": meta_raw,
        "method_name": method_name,
        "params": params,
        "return_type": return_type,
        "output_param_index": output_param_index,
        "from_cache": False,
    }


def fetch_batch(skip: int, limit: int = BATCH_SIZE) -> tuple[int, list[dict]]:
    payload = json.dumps(
        {"query": QUERY, "variables": {"limit": limit, "skip": skip}}
    ).encode("utf-8")
    for attempt in range(6):
        req = urllib.request.Request(
            LC_URL,
            data=payload,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Referer": "https://leetcode.com/problemset/",
                "User-Agent": USER_AGENT,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            if body.get("errors"):
                raise RuntimeError(str(body["errors"])[:240])
            node = body["data"]["questionList"]
            return int(node["totalNum"]), list(node["data"])
        except urllib.error.HTTPError as err:
            wait = min(30.0, 2.0 ** attempt * 1.5)
            if err.code == 429:
                wait = max(wait, 10.0)
            sys.stderr.write(f"[retry skip={skip} attempt={attempt+1} HTTP {err.code}] waiting {wait:.1f}s\n")
            time.sleep(wait)
        except Exception as err:
            wait = min(20.0, 1.5 ** attempt)
            sys.stderr.write(f"[retry skip={skip} attempt={attempt+1} err={err}] waiting {wait:.1f}s\n")
            time.sleep(wait)
    raise RuntimeError(f"Failed to fetch batch skip={skip} after retries")


def build_sqlite(records: list[dict], db_path: Path, gz_archive_path: Path) -> None:
    if db_path.exists():
        db_path.unlink()
    db_path.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(db_path))
    cur = conn.cursor()
    cur.execute("PRAGMA page_size = 4096")
    cur.execute("PRAGMA journal_mode = DELETE")
    cur.execute(
        """
        CREATE TABLE lc_meta (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
        """
    )
    cur.execute(
        """
        CREATE TABLE lc_problems (
            frontend_id TEXT PRIMARY KEY,
            numeric_id INTEGER,
            title_slug TEXT UNIQUE NOT NULL,
            title TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            is_paid_only INTEGER NOT NULL,
            topic_tags TEXT NOT NULL,
            ac_rate TEXT NOT NULL,
            likes INTEGER NOT NULL,
            dislikes INTEGER NOT NULL,
            has_content INTEGER NOT NULL,
            payload_gz BLOB NOT NULL
        )
        """
    )
    cur.execute("CREATE INDEX idx_lc_num ON lc_problems(numeric_id)")
    cur.execute("CREATE INDEX idx_lc_diff ON lc_problems(difficulty)")
    cur.execute("CREATE INDEX idx_lc_paid ON lc_problems(is_paid_only)")
    cur.execute("CREATE INDEX idx_lc_slug ON lc_problems(title_slug)")
    cur.execute(
        """
        CREATE VIRTUAL TABLE lc_problems_fts USING fts5(
            frontend_id,
            title,
            topic_tags,
            content='lc_problems',
            content_rowid='rowid'
        )
        """
    )

    raw_bytes = 0
    gz_bytes = 0
    free_count = 0
    paid_count = 0
    seen_ids: set[str] = set()
    seen_slugs: set[str] = set()

    for rec in records:
        fid = rec["question_frontend_id"]
        slug = rec["title_slug"]
        if not fid or not slug or fid in seen_ids or slug in seen_slugs:
            continue
        seen_ids.add(fid)
        seen_slugs.add(slug)

        num_id = int(fid) if fid.isdigit() else None
        is_paid = 1 if rec["is_paid_only"] else 0
        if is_paid:
            paid_count += 1
        else:
            free_count += 1

        tags_json = json.dumps(rec["topic_tags"], separators=(",", ":"))
        raw = json.dumps(rec, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
        gz = gzip.compress(raw, compresslevel=9)
        raw_bytes += len(raw)
        gz_bytes += len(gz)
        has_content = 1 if rec["content_html"] else 0

        cur.execute(
            """
            INSERT INTO lc_problems (
                frontend_id, numeric_id, title_slug, title, difficulty,
                is_paid_only, topic_tags, ac_rate, likes, dislikes,
                has_content, payload_gz
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                fid,
                num_id,
                slug,
                rec["title"],
                rec["difficulty"],
                is_paid,
                tags_json,
                rec["ac_rate"],
                rec["likes"],
                rec["dislikes"],
                has_content,
                gz,
            ),
        )

    cur.execute("INSERT INTO lc_problems_fts(lc_problems_fts) VALUES('rebuild')")

    total = len(seen_ids)
    updated_at = int(time.time())
    meta = {
        "total": str(total),
        "free_count": str(free_count),
        "paid_count": str(paid_count),
        "updated_at": str(updated_at),
        "raw_bytes": str(raw_bytes),
        "compressed_bytes": str(gz_bytes),
        "compression": "gzip",
    }
    cur.executemany("INSERT INTO lc_meta (key, value) VALUES (?, ?)", list(meta.items()))
    conn.commit()
    cur.execute("VACUUM")
    conn.close()

    # Also write a single highly-compressed .json.gz archive for backup / bulk sync
    archive_raw = json.dumps(
        {"meta": meta, "problems": records},
        separators=(",", ":"),
        ensure_ascii=False,
    ).encode("utf-8")
    with gzip.open(gz_archive_path, "wb", compresslevel=9) as fh:
        fh.write(archive_raw)

    db_size = db_path.stat().st_size
    archive_size = gz_archive_path.stat().st_size
    print(
        f"DONE total={total} free={free_count} paid={paid_count} "
        f"raw={raw_bytes/1024/1024:.2f}MB gz_sum={gz_bytes/1024/1024:.2f}MB "
        f"sqlite={db_size/1024/1024:.2f}MB archive_gz={archive_size/1024/1024:.2f}MB"
    )


def main() -> int:
    repo = Path(__file__).resolve().parent.parent
    out_dir = repo / "data"
    db_path = out_dir / "lc_catalog.sqlite3"
    gz_path = out_dir / "lc_catalog.json.gz"

    print("Probing LeetCode total question count...")
    t0 = time.time()
    total, first_batch = fetch_batch(0, BATCH_SIZE)
    print(f"Total LeetCode questions reported: {total} (got first {len(first_batch)} in {time.time()-t0:.1f}s)")

    all_raw: list[dict] = list(first_batch)
    skips = list(range(BATCH_SIZE, total, BATCH_SIZE))
    completed = 0

    with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        future_map = {pool.submit(fetch_batch, s, BATCH_SIZE): s for s in skips}
        for fut in concurrent.futures.as_completed(future_map):
            skip = future_map[fut]
            _, batch = fut.result()
            all_raw.extend(batch)
            completed += 1
            if completed % 10 == 0 or completed == len(skips):
                pct = (completed + 1) / (len(skips) + 1) * 100.0
                print(
                    f"  progress: {completed+1}/{len(skips)+1} batches ({pct:.1f}%) "
                    f"questions={len(all_raw)} elapsed={time.time()-t0:.1f}s",
                    flush=True,
                )

    print("Normalizing & compressing into SQLite + .json.gz...")
    normalized = [normalize_problem(q) for q in all_raw]
    normalized.sort(
        key=lambda r: (
            0 if r["question_frontend_id"].isdigit() else 1,
            int(r["question_frontend_id"]) if r["question_frontend_id"].isdigit() else 0,
            r["question_frontend_id"],
        )
    )
    build_sqlite(normalized, db_path, gz_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
