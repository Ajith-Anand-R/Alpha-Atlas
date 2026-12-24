import type {
  AnalyticsSummary,
  ApplicationStage,
  AttemptSource,
  Difficulty,
  DsaNodeStatus,
  ImportResumePayload,
  IntervalPreview,
  JavaRunResult,
  LayerReadiness,
  PlacementLayer,
  ProblemStatus,
  RecallCard,
  RecallRating,
  SnapshotPayload,
  StudyMode,
  StudyTask,
  StudyTaskKind,
  ThemeMode,
  WorkspaceState,
} from "../types";

const STORAGE_KEY = "alpha-atlas-preview-v1";

const nowDate = () => new Date().toISOString().slice(0, 10);
const nowStamp = () => {
  const d = new Date();
  return `${d.toISOString().slice(0, 10)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

function computeAnalytics(state: WorkspaceState): AnalyticsSummary {
  const layers: PlacementLayer[] = ["service_mnc", "core_sde", "product_sde"];
  const layer_readiness: LayerReadiness[] = layers.map((layer) => {
    const probs = state.problems.filter((p) => p.layers.includes(layer));
    const solved_count = probs.filter((p) => p.status === "solved" || p.status === "review").length;
    const problem_coverage = probs.length ? Math.round((solved_count / probs.length) * 100) : 0;
    const ind = probs.reduce((a, p) => a + p.independent_solves, 0);
    const ast = probs.reduce((a, p) => a + p.assisted_solves, 0);
    const independence_score = ind + ast ? Math.round((ind / (ind + ast)) * 100) : 0;
    const cards = state.recall_cards.filter((c) => c.layers.includes(layer));
    const retention_score = cards.length
      ? Math.round((cards.reduce((a, c) => a + c.retrievability, 0) / cards.length) * 100)
      : 0;
    const mods = state.cs_modules.filter((m) => m.layers.includes(layer));
    const fundamentals_score = mods.length
      ? Math.round(mods.reduce((a, m) => a + m.mastery_pct, 0) / mods.length)
      : 0;
    const overall_score = Math.min(
      100,
      Math.round(
        problem_coverage * 0.35 +
          independence_score * 0.25 +
          retention_score * 0.2 +
          fundamentals_score * 0.2
      )
    );
    return {
      layer,
      overall_score,
      problem_coverage,
      independence_score,
      retention_score,
      fundamentals_score,
      solved_count,
      total_count: probs.length,
    };
  });

  const unique_solved = state.problems.filter((p) => p.status === "solved" || p.status === "review").length;
  const independent_solves = state.problems.reduce((a, p) => a + p.independent_solves, 0);
  const assisted_solves = state.problems.reduce((a, p) => a + p.assisted_solves, 0);
  const avg_retention_pct = state.recall_cards.length
    ? Math.round(
        (state.recall_cards.reduce((a, c) => a + c.retrievability, 0) / state.recall_cards.length) *
          100
      )
    : 0;
  const overdue_cards = state.recall_cards.filter((c) => c.overdue_days >= 0).length;
  const active_applications = state.applications.filter((a) => a.stage !== "rejected").length;

  return {
    layer_readiness,
    unique_solved,
    total_problems: state.problems.length,
    independent_solves,
    assisted_solves,
    avg_retention_pct,
    overdue_cards,
    weekly_activity: state.weekly_activity,
    active_applications,
  };
}

function nextInterval(card: RecallCard, rating: RecallRating, hintsUsed: number): number {
  const base = Math.max(1, card.stability_days);
  const diffScale = 1.15 - (card.fsrs_difficulty - 1) * 0.04;
  const hintScale = Math.max(0.5, 1 - Math.min(3, hintsUsed) * 0.14);
  const raw =
    rating === "again"
      ? 1
      : rating === "hard"
        ? Math.max(1, base * 1.2 * diffScale * hintScale)
        : rating === "good"
          ? Math.max(2, base * 2.0 * diffScale * hintScale)
          : Math.max(4, base * 2.8 * diffScale * hintScale);
  return Math.max(1, Math.min(180, Math.round(raw)));
}

function generatePlan(state: WorkspaceState, mode: StudyMode, targetMinutes: number): StudyTask[] {
  const layers = state.settings.active_layers.length
    ? state.settings.active_layers
    : (["service_mnc", "core_sde", "product_sde"] as PlacementLayer[]);
  const budget = Math.max(30, targetMinutes);
  let spent = 0;
  let order = 0;
  const tasks: StudyTask[] = [];
  const scheduledProblemIds = new Set<string>();
  const push = (t: Omit<StudyTask, "order" | "completed">) => {
    if (spent + t.duration_min <= budget || tasks.length === 0) {
      spent += t.duration_min;
      order += 1;
      tasks.push({ ...t, completed: false, order });
    }
  };

  const overdue = state.recall_cards
    .filter((c) => c.overdue_days >= 0 && c.layers.some((l) => layers.includes(l)))
    .sort((a, b) => b.overdue_days - a.overdue_days);
  const maxRecall = mode === "revision" ? 4 : mode === "busy" ? 2 : 3;
  for (const c of overdue.slice(0, maxRecall)) {
    const layer = c.layers.find((l) => layers.includes(l)) ?? "core_sde";
    scheduledProblemIds.add(c.problem_id);
    push({
      id: `task-recall-${c.id}`,
      title: `Recall: ${c.title}`,
      kind: "recall",
      layer,
      duration_min: 18,
      reason:
        c.overdue_days > 0
          ? `Overdue recall (${c.overdue_days}d late · ${Math.round(c.retrievability * 100)}% retention)`
          : `Due today · pattern: ${c.pattern}`,
      target_view: "recall",
    });
  }

  const app = state.applications.find(
    (a) => (a.stage === "interview" || a.stage === "assessment") && layers.includes(a.layer)
  );
  if (app) {
    push({
      id: `task-app-${app.id}`,
      title: `Prep checklist: ${app.company} (${app.role})`,
      kind: "placement",
      layer: app.layer,
      duration_min: 30,
      reason: `${app.stage === "interview" ? "Upcoming interview" : "Active assessment"} · ${app.focus_topics.join(", ") || "Checklist"}`,
      target_view: "board",
    });
  }

  const practice = state.problems
    .filter((p) => !scheduledProblemIds.has(p.id) && (p.status === "todo" || p.status === "review") && p.layers.some((l) => layers.includes(l)))
    .sort((a, b) => Number(a.status === "todo") - Number(b.status === "todo") || a.confidence - b.confidence);
  const maxPractice = mode === "weekend" ? 4 : mode === "busy" || mode === "revision" ? 1 : 2;
  for (const p of practice.slice(0, maxPractice)) {
    const layer = p.layers.find((l) => layers.includes(l)) ?? "core_sde";
    push({
      id: `task-prob-${p.id}`,
      title: `Solve #${p.leetcode_num}: ${p.title}`,
      kind: "practice",
      layer,
      duration_min: p.difficulty === "easy" ? 25 : p.difficulty === "medium" ? 40 : 55,
      reason:
        p.status === "review"
          ? `Weak confidence (${p.confidence}/5) · revisit edge cases`
          : `Pattern coverage: ${p.topics[0] ?? "Core DSA"}`,
      target_view: "problems",
    });
  }

  const cs = state.cs_modules
    .filter((m) => m.layers.some((l) => layers.includes(l)))
    .sort((a, b) => a.mastery_pct - b.mastery_pct)[0];
  if (cs) {
    push({
      id: `task-cs-${cs.id}`,
      title: `Revise: ${cs.title}`,
      kind: "fundamentals",
      layer: cs.layers.find((l) => layers.includes(l)) ?? "service_mnc",
      duration_min: 25,
      reason: `Lowest CS mastery (${cs.mastery_pct}%)`,
      target_view: "java",
    });
  }
  return tasks;
}

function createSeed(): WorkspaceState {
  const base: WorkspaceState = {
    settings: {
      user_name: "Ajith",
      theme: "dark",
      active_layers: ["service_mnc", "core_sde", "product_sde"],
      study_mode: "normal",
      daily_target_minutes: 180,
      streak_days: 12,
      alpha_cloud_url: "https://alpha-cloud.local/api/lc/v1",
      device_id: "browser-preview-01",
      last_snapshot_at: nowStamp(),
    },
    problems: [
      {
        id: "lc-1", leetcode_num: 1, title: "Two Sum", url: "https://leetcode.com/problems/two-sum/",
        difficulty: "easy", layers: ["service_mnc", "core_sde"], topics: ["Arrays", "Hash Map"], companies: ["TCS", "Zoho", "Amazon"],
        status: "solved", time_complexity: "O(n)", space_complexity: "O(n)", attempts: 2, independent_solves: 2, assisted_solves: 0,
        avg_minutes: 12, hints_used: 0, confidence: 5, first_solved_at: "2026-12-02", last_solved_at: "2026-12-18",
        mistakes: "Check self-pairing edge case when inserting before lookup.",
        java_solution: "public int[] twoSum(int[] nums, int target) {\n    Map<Integer, Integer> map = new HashMap<>();\n    for (int i = 0; i < nums.length; i++) {\n        int need = target - nums[i];\n        if (map.containsKey(need)) return new int[]{map.get(need), i};\n        map.put(nums[i], i);\n    }\n    return new int[]{};\n}",
        prompt_summary: "Return indices of two numbers in nums adding up to target.",
      },
      {
        id: "lc-3", leetcode_num: 3, title: "Longest Substring Without Repeating Characters",
        url: "https://leetcode.com/problems/longest-substring-without-repeating-characters/",
        difficulty: "medium", layers: ["service_mnc", "core_sde", "product_sde"], topics: ["Sliding Window", "Hash Map"], companies: ["Zoho", "Freshworks", "Amazon"],
        status: "review", time_complexity: "O(n)", space_complexity: "O(min(n,m))", attempts: 3, independent_solves: 1, assisted_solves: 2,
        avg_minutes: 28, hints_used: 2, confidence: 3, first_solved_at: "2026-12-05", last_solved_at: "2026-12-17",
        mistakes: "Forgot Math.max(left, lastSeen + 1) — window moved backwards!",
        java_solution: "public int lengthOfLongestSubstring(String s) {\n    int[] last = new int[128];\n    Arrays.fill(last, -1);\n    int left = 0, best = 0;\n    for (int r = 0; r < s.length(); r++) {\n        char c = s.charAt(r);\n        left = Math.max(left, last[c] + 1);\n        last[c] = r;\n        best = Math.max(best, r - left + 1);\n    }\n    return best;\n}",
        prompt_summary: "Find length of the longest substring without duplicate characters.",
      },
      {
        id: "lc-33", leetcode_num: 33, title: "Search in Rotated Sorted Array",
        url: "https://leetcode.com/problems/search-in-rotated-sorted-array/",
        difficulty: "medium", layers: ["core_sde", "product_sde"], topics: ["Binary Search"], companies: ["Zoho", "Razorpay", "Amazon"],
        status: "review", time_complexity: "O(log n)", space_complexity: "O(1)", attempts: 2, independent_solves: 1, assisted_solves: 1,
        avg_minutes: 31, hints_used: 1, confidence: 3, first_solved_at: "2026-12-09", last_solved_at: "2026-12-15",
        mistakes: "Mixed <= and < when deciding sorted half.",
        java_solution: "int l = 0, r = nums.length - 1;\nwhile (l <= r) {\n    int m = l + (r - l) / 2;\n    if (nums[m] == target) return m;\n    if (nums[l] <= nums[m]) {\n        if (nums[l] <= target && target < nums[m]) r = m - 1;\n        else l = m + 1;\n    } else {\n        if (nums[m] < target && target <= nums[r]) l = m + 1;\n        else r = m - 1;\n    }\n}\nreturn -1;",
        prompt_summary: "Search target in O(log n) inside a rotated distinct sorted array.",
      },
      {
        id: "lc-53", leetcode_num: 53, title: "Maximum Subarray",
        url: "https://leetcode.com/problems/maximum-subarray/",
        difficulty: "medium", layers: ["service_mnc", "core_sde"], topics: ["Arrays", "DP"], companies: ["TCS", "Infosys", "Zoho"],
        status: "solved", time_complexity: "O(n)", space_complexity: "O(1)", attempts: 2, independent_solves: 2, assisted_solves: 0,
        avg_minutes: 15, hints_used: 0, confidence: 5, first_solved_at: "2026-12-01", last_solved_at: "2026-12-16",
        mistakes: "Initialize best = nums[0], not 0, to handle all-negative arrays.",
        java_solution: "int cur = nums[0], best = nums[0];\nfor (int i = 1; i < nums.length; i++) {\n    cur = Math.max(nums[i], cur + nums[i]);\n    best = Math.max(best, cur);\n}\nreturn best;",
        prompt_summary: "Find contiguous subarray with the largest sum (Kadane's algorithm).",
      },
      {
        id: "lc-146", leetcode_num: 146, title: "LRU Cache",
        url: "https://leetcode.com/problems/lru-cache/",
        difficulty: "medium", layers: ["core_sde", "product_sde"], topics: ["Linked List", "Hash Map", "Design"], companies: ["Amazon", "Atlassian", "Razorpay"],
        status: "attempted", time_complexity: "O(1)", space_complexity: "O(cap)", attempts: 2, independent_solves: 0, assisted_solves: 2,
        avg_minutes: 45, hints_used: 3, confidence: 2, first_solved_at: null, last_solved_at: null,
        mistakes: "Pointer order bug while evicting tail node in doubly linked list.",
        java_solution: "// HashMap<Integer, Node> + sentinel head/tail doubly linked list\n// moveToFront(node) on get & put; evict tail.prev on capacity overflow.",
        prompt_summary: "Design O(1) get and put cache with Least Recently Used eviction.",
      },
      {
        id: "lc-42", leetcode_num: 42, title: "Trapping Rain Water",
        url: "https://leetcode.com/problems/trapping-rain-water/",
        difficulty: "hard", layers: ["product_sde"], topics: ["Two Pointers", "Stack"], companies: ["Amazon", "Flipkart", "Swiggy"],
        status: "todo", time_complexity: "O(n)", space_complexity: "O(1)", attempts: 0, independent_solves: 0, assisted_solves: 0,
        avg_minutes: 0, hints_used: 0, confidence: 1, first_solved_at: null, last_solved_at: null,
        mistakes: "", java_solution: "// Two-pointer leftMax/rightMax inward sweep",
        prompt_summary: "Compute trapped rainwater between elevation bars.",
      },
      {
        id: "lc-200", leetcode_num: 200, title: "Number of Islands",
        url: "https://leetcode.com/problems/number-of-islands/",
        difficulty: "medium", layers: ["core_sde", "product_sde"], topics: ["Graphs", "BFS/DFS"], companies: ["Amazon", "Swiggy", "Zoho"],
        status: "solved", time_complexity: "O(m·n)", space_complexity: "O(m·n)", attempts: 1, independent_solves: 1, assisted_solves: 0,
        avg_minutes: 22, hints_used: 0, confidence: 4, first_solved_at: "2026-12-12", last_solved_at: "2026-12-12",
        mistakes: "", java_solution: "// DFS flood-fill marking visited cells '0'",
        prompt_summary: "Count connected components of '1's in a 2D grid.",
      },
      {
        id: "lc-20", leetcode_num: 20, title: "Valid Parentheses",
        url: "https://leetcode.com/problems/valid-parentheses/",
        difficulty: "easy", layers: ["service_mnc", "core_sde"], topics: ["Stack", "Strings"], companies: ["TCS", "Accenture", "Cognizant"],
        status: "solved", time_complexity: "O(n)", space_complexity: "O(n)", attempts: 1, independent_solves: 1, assisted_solves: 0,
        avg_minutes: 9, hints_used: 0, confidence: 5, first_solved_at: "2026-12-03", last_solved_at: "2026-12-03",
        mistakes: "", java_solution: "// Deque<Character> push expected closing bracket",
        prompt_summary: "Verify balanced brackets using a stack.",
      },
    ],
    attempts: [
      { id: "att-1", problem_id: "lc-3", timestamp: "2026-12-17 21:10", duration_min: 26, hints_used: 1, confidence: 3, source: "assisted", note: "Fixed left pointer clamp with Math.max." },
      { id: "att-2", problem_id: "lc-1", timestamp: "2026-12-18 10:05", duration_min: 10, hints_used: 0, confidence: 5, source: "independent", note: "Clean one-pass HashMap solve." },
    ],
    recall_cards: [
      {
        id: "rc-3", problem_id: "lc-3", title: "Longest Substring Without Repeating", pattern: "Sliding Window",
        difficulty: "medium", layers: ["service_mnc", "core_sde", "product_sde"],
        fsrs_difficulty: 6.2, stability_days: 3.0, retrievability: 0.64, elapsed_days: 5, interval_days: 3,
        due_date: "2026-12-22", overdue_days: 2, reps: 2, lapses: 1, mastery_score: 58,
        hints: ["Maintain a window [left, right] with unique chars.", "Store each char's last index to jump left directly.", "Clamp left = Math.max(left, last[c] + 1)."],
        variation_prompt: "Now allow at most K distinct characters in the substring.",
      },
      {
        id: "rc-33", problem_id: "lc-33", title: "Search in Rotated Sorted Array", pattern: "Binary Search",
        difficulty: "medium", layers: ["core_sde", "product_sde"],
        fsrs_difficulty: 5.5, stability_days: 4.5, retrievability: 0.74, elapsed_days: 5, interval_days: 4,
        due_date: "2026-12-23", overdue_days: 1, reps: 2, lapses: 0, mastery_score: 66,
        hints: ["At least one half around mid is strictly sorted.", "Check if target falls inside the sorted half bounds."],
        variation_prompt: "What breaks when duplicate elements are allowed (LC 81)?",
      },
      {
        id: "rc-146", problem_id: "lc-146", title: "LRU Cache", pattern: "HashMap + DLL",
        difficulty: "medium", layers: ["core_sde", "product_sde"],
        fsrs_difficulty: 7.1, stability_days: 2.0, retrievability: 0.59, elapsed_days: 2, interval_days: 2,
        due_date: "2026-12-24", overdue_days: 0, reps: 1, lapses: 1, mastery_score: 42,
        hints: ["Combine HashMap for O(1) lookup with doubly linked list for O(1) reorder.", "Use dummy head and tail sentinels to avoid null checks."],
        variation_prompt: "How would you extend this to LFU Cache in O(1)?",
      },
      {
        id: "rc-53", problem_id: "lc-53", title: "Maximum Subarray", pattern: "Kadane / DP",
        difficulty: "medium", layers: ["service_mnc", "core_sde"],
        fsrs_difficulty: 3.2, stability_days: 11.0, retrievability: 0.93, elapsed_days: 3, interval_days: 11,
        due_date: "2027-01-01", overdue_days: -8, reps: 5, lapses: 0, mastery_score: 91,
        hints: ["Decide whether to extend previous sum or start fresh at nums[i]."],
        variation_prompt: "Modify to handle circular subarrays (LC 918).",
      },
    ],
    dsa_nodes: [
      { id: "java-basics", title: "Java Fundamentals", subtitle: "Syntax, I/O, Collections", prerequisites: [], layers: ["service_mnc", "core_sde", "product_sde"], status: "mastered", mastery_pct: 92, pos_x: 0, pos_y: 120, theory: "Core syntax, String pool, HashMap/ArrayDeque/PriorityQueue fluency.", java_template: "Deque<Integer> q = new ArrayDeque<>();\nMap<Integer, Integer> freq = new HashMap<>();", common_mistakes: ["Using Integer == instead of .equals() above 127."], problem_ids: ["lc-1", "lc-20"] },
      { id: "arrays-hashing", title: "Arrays & Hashing", subtitle: "Prefix, Freq Maps", prerequisites: ["java-basics"], layers: ["service_mnc", "core_sde", "product_sde"], status: "mastered", mastery_pct: 86, pos_x: 260, pos_y: 40, theory: "Trade O(n) space for O(1) lookups using HashMap/HashSet and prefix sums.", java_template: "freq.put(x, freq.getOrDefault(x, 0) + 1);", common_mistakes: ["Overflow on prefix sums — use long."], problem_ids: ["lc-1", "lc-53"] },
      { id: "two-pointers", title: "Two Pointers", subtitle: "Opposite & Fast/Slow", prerequisites: ["arrays-hashing"], layers: ["service_mnc", "core_sde", "product_sde"], status: "in_progress", mastery_pct: 68, pos_x: 520, pos_y: 0, theory: "Monotonic inward or fast/slow sweeps reduce O(n^2) pairs to O(n).", java_template: "int l = 0, r = n - 1;\nwhile (l < r) { /* adjust l or r */ }", common_mistakes: ["Skipping duplicate checks incorrectly."], problem_ids: ["lc-42"] },
      { id: "sliding-window", title: "Sliding Window", subtitle: "Dynamic Subarrays", prerequisites: ["arrays-hashing"], layers: ["service_mnc", "core_sde", "product_sde"], status: "in_progress", mastery_pct: 58, pos_x: 520, pos_y: 130, theory: "Expand right pointer, shrink left until invariant holds.", java_template: "for (int r = 0; r < n; r++) {\n  // expand\n  while (invalid) { /* shrink l++ */ }\n  best = Math.max(best, r - l + 1);\n}", common_mistakes: ["Moving left pointer backward on stale map index."], problem_ids: ["lc-3"] },
      { id: "binary-search", title: "Binary Search", subtitle: "Sorted & On Answer", prerequisites: ["arrays-hashing"], layers: ["core_sde", "product_sde"], status: "in_progress", mastery_pct: 62, pos_x: 520, pos_y: 260, theory: "Eliminate half the search space each iteration when monotonicity holds.", java_template: "int mid = l + (r - l) / 2;", common_mistakes: ["Infinite loop with l = mid without rounding mid up."], problem_ids: ["lc-33"] },
      { id: "stack-queue", title: "Stack & Queue", subtitle: "Monotonic & BFS", prerequisites: ["java-basics"], layers: ["service_mnc", "core_sde"], status: "mastered", mastery_pct: 80, pos_x: 260, pos_y: 220, theory: "Use ArrayDeque for LIFO/FIFO and monotonic stacks for Next Greater Element.", java_template: "while (!st.isEmpty() && nums[st.peek()] < cur) st.pop();", common_mistakes: ["Forgetting to check isEmpty() before peek()."], problem_ids: ["lc-20"] },
      { id: "linked-list", title: "Linked List", subtitle: "Reversal & LRU", prerequisites: ["stack-queue"], layers: ["service_mnc", "core_sde", "product_sde"], status: "ready", mastery_pct: 48, pos_x: 780, pos_y: 260, theory: "Dummy head/tail sentinels simplify insertion, deletion, and cycle detection.", java_template: "Node dummy = new Node(0, head);", common_mistakes: ["Losing next reference before rewiring pointers."], problem_ids: ["lc-146"] },
      { id: "graphs", title: "Graphs & BFS/DFS", subtitle: "Grid, Topo, Dijkstra", prerequisites: ["sliding-window", "stack-queue"], layers: ["core_sde", "product_sde"], status: "in_progress", mastery_pct: 55, pos_x: 780, pos_y: 60, theory: "Model relationships as adjacency lists; mark visited on enqueue in BFS.", java_template: "int[][] dirs = {{1,0},{-1,0},{0,1},{0,-1}};", common_mistakes: ["Marking visited on dequeue causes duplicate queue pushes."], problem_ids: ["lc-200"] },
      { id: "dp", title: "Dynamic Programming", subtitle: "1D, 2D & Subsets", prerequisites: ["graphs", "binary-search"], layers: ["product_sde"], status: "locked", mastery_pct: 28, pos_x: 1040, pos_y: 140, theory: "Define state, base case, transition, and iteration order before coding.", java_template: "dp[i] = Math.max(dp[i-1], dp[i-2] + nums[i]);", common_mistakes: ["Off-by-one indexing between memo and tabulation."], problem_ids: ["lc-53"] },
    ],
    java_snippets: [
      {
        id: "snip-sliding", title: "Sliding Window Template", category: "DSA Pattern",
        code: "import java.util.*;\n\npublic class Main {\n    static int longestUnique(String s) {\n        int[] last = new int[128];\n        Arrays.fill(last, -1);\n        int l = 0, best = 0;\n        for (int r = 0; r < s.length(); r++) {\n            char c = s.charAt(r);\n            l = Math.max(l, last[c] + 1);\n            last[c] = r;\n            best = Math.max(best, r - l + 1);\n        }\n        return best;\n    }\n    public static void main(String[] args) {\n        System.out.println(longestUnique(\"abcabcbb\"));\n    }\n}\n",
        stdin: "", expected_hint: "3",
      },
      {
        id: "snip-streams", title: "Java Streams GroupingBy", category: "Collections",
        code: "import java.util.*;\nimport java.util.stream.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<String> list = List.of(\"Zoho\", \"TCS\", \"Zoho\", \"Amazon\");\n        System.out.println(list.stream().collect(Collectors.groupingBy(c -> c, Collectors.counting())));\n    }\n}\n",
        stdin: "", expected_hint: "{Zoho=2, TCS=1, Amazon=1}",
      },
    ],
    cs_modules: [
      { id: "cs-java-oop", title: "Core Java & OOP", layers: ["service_mnc", "core_sde"], mastery_pct: 84, key_points: ["Encapsulation, Inheritance, Polymorphism, Abstraction.", "String Pool immutability, StringBuilder vs StringBuffer.", "equals() & hashCode() contract for HashMap keys."], flashcards: [["Why is String immutable?", "String Pool sharing, security, cached hashCode, thread-safety."], ["Abstract class vs Interface?", "Abstract holds state & single inheritance; interface supports multiple impl & default methods."]] },
      { id: "cs-collections", title: "Java Collections", layers: ["service_mnc", "core_sde", "product_sde"], mastery_pct: 76, key_points: ["ArrayList vs LinkedList memory & lookup tradeoffs.", "HashMap treeifies bucket at >=8 with capacity >=64.", "Fail-fast vs fail-safe iterators."], flashcards: [["Comparable vs Comparator?", "Comparable is natural order inside class; Comparator is external/custom ordering."], ["Why HashMap needs power-of-2 capacity?", "Fast bitwise index (n - 1) & hash."]] },
      { id: "cs-jvm-concurrency", title: "JVM & Memory Model", layers: ["core_sde", "product_sde"], mastery_pct: 54, key_points: ["Heap (Eden/Survivor/Old), Stack, Metaspace, G1GC.", "ClassLoader delegation hierarchy.", "GC roots & generational collection."], flashcards: [["Stack vs Heap?", "Stack is thread-local frames; Heap is shared GC-managed objects."], ["OOM vs StackOverflow?", "OOM exhausts Heap/Metaspace; SOF exhausts call stack."]] },
      { id: "cs-concurrency", title: "Concurrency & Threads", layers: ["core_sde", "product_sde"], mastery_pct: 48, key_points: ["volatile guarantees visibility, NOT atomicity.", "ExecutorService, CompletableFuture, ForkJoinPool.", "Deadlock prevention via lock ordering."], flashcards: [["Does volatile make count++ safe?", "No — read-modify-write needs AtomicInteger or lock."], ["ConcurrentHashMap vs synchronizedMap?", "Per-bin CAS/locking vs full-map mutex."]] },
      { id: "cs-dbms-sql", title: "DBMS, SQL & Indexing", layers: ["service_mnc", "core_sde", "product_sde"], mastery_pct: 68, key_points: ["ACID, 1NF–BCNF, clustered vs non-clustered B+Tree.", "Isolation levels & dirty/phantom reads.", "Window functions: ROW_NUMBER, RANK, DENSE_RANK."], flashcards: [["WHERE vs HAVING?", "WHERE filters rows pre-GROUP BY; HAVING filters groups post-GROUP BY."], ["Why B+Trees for indexes?", "High fan-out lowers disk I/O + linked leaves speed ranges."]] },
      { id: "cs-os", title: "OS Fundamentals", layers: ["service_mnc", "core_sde", "product_sde"], mastery_pct: 62, key_points: ["Process vs Thread, 4 Coffman deadlock conditions.", "Virtual memory, paging, TLB, page faults.", "CPU scheduling: RR, SJF, CFS."], flashcards: [["Mutex vs Semaphore?", "Mutex has single-thread ownership; Semaphore counts N permits."], ["What is thrashing?", "Spending more time swapping pages than running instructions."]] },
      { id: "cs-os-net", title: "Computer Networks", layers: ["service_mnc", "core_sde", "product_sde"], mastery_pct: 60, key_points: ["OSI 7 vs TCP/IP 4 layers, DNS, NAT.", "TCP 3-way handshake vs UDP.", "TLS 1.3, HTTP/2 multiplexing, HTTP/3 QUIC."], flashcards: [["TCP vs UDP?", "TCP = reliable ordered; UDP = low-latency streams."], ["URL to render steps?", "DNS -> TCP -> TLS -> HTTP -> Parse/Render."]] },
      { id: "cs-rest-spring", title: "REST APIs & Spring", layers: ["core_sde", "product_sde"], mastery_pct: 58, key_points: ["Stateless resources, cursor pagination, idempotency keys.", "Status codes 200/201/204/400/401/403/404/409/429/500.", "Spring IoC/DI, @Transactional proxies."], flashcards: [["401 vs 403?", "401 unauthenticated; 403 unauthorized (forbidden)."], ["PUT vs PATCH?", "PUT replaces idempotently; PATCH partially updates."]] },
      { id: "cs-git", title: "Git & Dev Workflows", layers: ["service_mnc", "core_sde"], mastery_pct: 79, key_points: ["fetch vs pull, merge vs rebase.", "revert (public undo) vs reset (local).", "CI checks & .gitignore secret hygiene."], flashcards: [["reset vs revert?", "reset moves HEAD; revert adds an inverse commit."], ["When to interactive rebase?", "Clean local WIP commits before PR review."]] },
      { id: "cs-aptitude", title: "Aptitude & Quant", layers: ["service_mnc"], mastery_pct: 71, key_points: ["Percentages, ratios, profit/loss, TSD, work & pipes.", "P&C, probability, divisibility rules.", "Syllogisms, seating, DI speed drills."], flashcards: [["Relative speed of trains?", "Same dir: |v1-v2|; Opposite: v1+v2."], ["nCr vs nPr?", "nPr ordered; nCr unordered selection."]] },
    ],
    resume_folders: [
      { id: "f-java", name: "Java Developer", parent_id: null, color: "indigo" },
      { id: "f-sde", name: "SDE / Product", parent_id: null, color: "violet" },
      { id: "f-campus", name: "On-Campus Drives", parent_id: null, color: "cyan" },
      { id: "f-mnc", name: "MNC & Service", parent_id: "f-campus", color: "sky" },
      { id: "f-certs", name: "Certificates", parent_id: null, color: "emerald" },
    ],
    resume_docs: [
      {
        id: "doc-1", folder_id: "f-java", name: "Ajith_Java_Backend_v2.4.pdf", ext: "pdf",
        blake3_hash: "8f4e2a9c1b7d3e6f0a2b4c6d8e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d5e7f",
        size_bytes: 184320, local_path: null, is_imported: false, is_default: true, favorite: true, archived: false,
        tags: ["Java", "Spring", "SQL"], target_role: "Java Backend Developer", updated_at: "2026-12-20",
        versions: [{ version: "v2.4", updated_at: "2026-12-20", blake3_hash: "8f4e2a9c...", size_bytes: 184320, note: "Quantified Alpha Cloud latency metrics." }],
      },
      {
        id: "doc-2", folder_id: "f-sde", name: "Ajith_SDE1_Product_v1.9.pdf", ext: "pdf",
        blake3_hash: "1c3e5a7b9d2f4e6a8c0b2d4f6a8c0e2b4d6f8a0c2e4b6d8f0a2c4e6b8d0f2a4c",
        size_bytes: 196608, local_path: null, is_imported: false, is_default: true, favorite: false, archived: false,
        tags: ["DSA", "Rust", "Systems"], target_role: "SDE-1 Product", updated_at: "2026-12-18",
        versions: [{ version: "v1.9", updated_at: "2026-12-18", blake3_hash: "1c3e5a7b...", size_bytes: 196608, note: "Added Alpha Atlas Rust workspace highlight." }],
      },
    ],
    applications: [
      { id: "app-zoho", company: "Zoho", role: "Software Developer (Java)", layer: "core_sde", stage: "interview", ctc_band: "8 – 12 LPA", location: "Chennai", channel: "On-Campus", deadline: "2026-12-28", resume_id: "doc-1", checklist: [{ id: "z1", label: "Practice machine coding round", done: true }, { id: "z2", label: "Revise Java OOP & Collections", done: false }], notes: "Focus on clean LLD and edge cases without heavy libs.", focus_topics: ["Machine Coding", "Core Java", "Strings"] },
      { id: "app-tcs", company: "TCS Prime", role: "Software Engineer", layer: "service_mnc", stage: "assessment", ctc_band: "9 – 11 LPA", location: "Bengaluru", channel: "On-Campus", deadline: "2026-12-27", resume_id: "doc-1", checklist: [{ id: "t1", label: "2 mock aptitude timed drills", done: false }], notes: "NQT coding section + CS fundamentals.", focus_topics: ["Aptitude", "SQL", "Arrays"] },
      { id: "app-razorpay", company: "Razorpay", role: "SDE-1 Backend", layer: "product_sde", stage: "applied", ctc_band: "18 – 24 LPA", location: "Bengaluru", channel: "Referral", deadline: "2027-01-05", resume_id: "doc-2", checklist: [{ id: "r1", label: "Follow up on referral", done: true }], notes: "Highlight REST API idempotency from Alpha Cloud.", focus_topics: ["Graphs", "Concurrency", "REST"] },
      { id: "app-amazon", company: "Amazon", role: "SDE-1 (2027 Batch)", layer: "product_sde", stage: "saved", ctc_band: "24 – 36 LPA", location: "Hyderabad", channel: "Off-Campus", deadline: "2027-01-12", resume_id: "doc-2", checklist: [], notes: "Prepare Leadership Principles STAR stories.", focus_topics: ["Graphs", "DP", "LP"] },
    ],
    notes: [
      { id: "note-sw", title: "Sliding Window Cheat Sheet", category: "Pattern", content: "# Sliding Window Invariant\n\nUse when asked for **contiguous** subarray/substring optimizing length, sum, or count.\n\n## Template\n```java\nint l = 0;\nfor (int r = 0; r < n; r++) {\n    // add nums[r]\n    while (invalid) {\n        // remove nums[l++]\n    }\n    best = Math.max(best, r - l + 1);\n}\n```\n\n- Fixed window: shrink when `r - l + 1 > k`\n- Variable window: shrink while constraint violated", tags: ["sliding-window", "dsa", "java"], favorite: true, linked_problems: ["lc-3"], linked_topics: ["sliding-window"], linked_companies: ["Zoho", "Amazon"], updated_at: "2026-12-21" },
      { id: "note-mistakes", title: "Top Repeated Coding Mistakes", category: "Mistake", content: "# Mistakes to Never Repeat\n\n1. **Binary Search overflow:** always use `l + (r - l) / 2`.\n2. **Sliding Window left jump:** clamp `l = Math.max(l, last[c] + 1)`.\n3. **Kadane initialization:** start with `nums[0]`, not `0`.\n4. **HashMap Integer keys:** never compare boxed `Integer` with `==`.", tags: ["mistakes", "review"], favorite: true, linked_problems: ["lc-3", "lc-33", "lc-53"], linked_topics: ["binary-search"], linked_companies: [], updated_at: "2026-12-22" },
    ],
    daily_plan: [],
    weekly_activity: [
      { day: "Mon", minutes: 145, items: 4 },
      { day: "Tue", minutes: 190, items: 6 },
      { day: "Wed", minutes: 120, items: 3 },
      { day: "Thu", minutes: 210, items: 7 },
      { day: "Fri", minutes: 165, items: 5 },
      { day: "Sat", minutes: 260, items: 8 },
      { day: "Sun", minutes: 130, items: 4 },
    ],
  };
  base.daily_plan = generatePlan(base, base.settings.study_mode, base.settings.daily_target_minutes);
  return base;
}

function loadState(): WorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as WorkspaceState;
      if (parsed && parsed.settings && Array.isArray(parsed.problems)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt cache
  }
  const seed = createSeed();
  saveState(seed);
  return seed;
}

function saveState(state: WorkspaceState): void {
  state.settings.last_snapshot_at = nowStamp();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}

function payloadOf(state: WorkspaceState): SnapshotPayload {
  const mobile = typeof window !== "undefined" && window.innerWidth < 768;
  return {
    state: structuredClone(state),
    analytics: computeAnalytics(state),
    snapshot_path: "browser://localStorage/alpha-atlas-preview-v1",
    jdk: {
      available: false,
      version: "Preview Mode (OpenJDK 21 runs inside Windows Tauri app)",
      javac_path: "",
      java_path: "",
      timeout_secs: 5,
      max_heap: "-Xmx128m",
      output_cap_kb: 64,
    },
    platform: mobile ? "mobile" : "desktop",
  };
}

function reconcilePlan(state: WorkspaceState): void {
  const probIds = new Set(state.problems.map((p) => p.id));
  const cardMap = new Map(state.recall_cards.map((c) => [c.id, c]));
  state.daily_plan = state.daily_plan.filter((t) => {
    if (t.id.startsWith("task-prob-")) return probIds.has(t.id.slice("task-prob-".length));
    if (t.id.startsWith("task-recall-")) return cardMap.has(t.id.slice("task-recall-".length));
    return true;
  });
  for (const t of state.daily_plan) {
    if (t.id.startsWith("task-recall-")) {
      const card = cardMap.get(t.id.slice("task-recall-".length));
      if (card) t.completed = card.overdue_days < 0;
    } else if (t.id.startsWith("task-prob-")) {
      const prob = state.problems.find((p) => p.id === t.id.slice("task-prob-".length));
      if (prob && prob.status === "solved") t.completed = true;
    }
  }
  state.daily_plan.sort((a, b) => a.order - b.order);
  state.daily_plan.forEach((t, i) => { t.order = i + 1; });
}

function mutate(fn: (s: WorkspaceState) => void): Promise<SnapshotPayload> {
  const state = loadState();
  fn(state);
  saveState(state);
  return Promise.resolve(payloadOf(state));
}

export const previewBackend = {
  getWorkspace: async () => payloadOf(loadState()),
  saveSnapshotNow: () => mutate(() => {}),
  setTheme: (theme: ThemeMode) => mutate((s) => { s.settings.theme = theme; }),
  updateProfileSettings: (userName: string, dailyTargetMinutes: number, streakDays: number) =>
    mutate((s) => {
      if (userName.trim()) s.settings.user_name = userName.trim();
      s.settings.daily_target_minutes = Math.max(30, Math.min(600, dailyTargetMinutes));
      s.settings.streak_days = Math.max(0, streakDays);
    }),
  updateStudyPreferences: (activeLayers: PlacementLayer[], studyMode: StudyMode, dailyTargetMinutes: number) =>
    mutate((s) => {
      s.settings.active_layers = activeLayers.length ? activeLayers : ["service_mnc", "core_sde", "product_sde"];
      s.settings.study_mode = studyMode;
      s.settings.daily_target_minutes = Math.max(30, Math.min(600, dailyTargetMinutes));
      s.daily_plan = generatePlan(s, studyMode, s.settings.daily_target_minutes);
    }),
  regenerateDailyPlan: () =>
    mutate((s) => {
      s.daily_plan = generatePlan(s, s.settings.study_mode, s.settings.daily_target_minutes);
    }),
  addCustomTask: (p: { title: string; kind: StudyTaskKind; layer: PlacementLayer; durationMin: number; reason: string; targetView: string }) =>
    mutate((s) => {
      const order = Math.max(0, ...s.daily_plan.map((t) => t.order)) + 1;
      s.daily_plan.push({
        id: uid("task"),
        title: p.title.trim(),
        kind: p.kind,
        layer: p.layer,
        duration_min: p.durationMin,
        reason: p.reason.trim() || "Custom task added by you",
        target_view: (p.targetView || "today") as StudyTask["target_view"],
        completed: false,
        order,
      });
    }),
  deleteTask: (taskId: string) =>
    mutate((s) => {
      s.daily_plan = s.daily_plan.filter((t) => t.id !== taskId).map((t, i) => ({ ...t, order: i + 1 }));
    }),
  toggleTaskComplete: (taskId: string) =>
    mutate((s) => {
      const t = s.daily_plan.find((x) => x.id === taskId);
      if (t) t.completed = !t.completed;
    }),
  reorderTask: (taskId: string, direction: "up" | "down") =>
    mutate((s) => {
      s.daily_plan.sort((a, b) => a.order - b.order);
      const idx = s.daily_plan.findIndex((t) => t.id === taskId);
      const swap = direction === "up" ? idx - 1 : idx + 1;
      if (idx >= 0 && swap >= 0 && swap < s.daily_plan.length) {
        [s.daily_plan[idx], s.daily_plan[swap]] = [s.daily_plan[swap], s.daily_plan[idx]];
        s.daily_plan.forEach((t, i) => { t.order = i + 1; });
      }
    }),
  logAttempt: (p: { problemId: string; durationMin: number; hintsUsed: number; confidence: number; source: AttemptSource; note: string; status: ProblemStatus }) =>
    mutate((s) => {
      const prob = s.problems.find((x) => x.id === p.problemId);
      if (!prob) return;
      prob.avg_minutes = Math.round((prob.avg_minutes * prob.attempts + p.durationMin) / (prob.attempts + 1));
      prob.attempts += 1;
      prob.hints_used += p.hintsUsed;
      prob.confidence = p.confidence;
      prob.status = p.status;
      if (p.source === "independent") prob.independent_solves += 1;
      else prob.assisted_solves += 1;
      if (p.status === "solved" || p.status === "review") {
        prob.first_solved_at ??= nowDate();
        prob.last_solved_at = nowDate();
      }
      if (p.note.trim()) prob.mistakes = p.note.trim();
      s.attempts.unshift({ id: uid("att"), problem_id: p.problemId, timestamp: nowStamp(), duration_min: p.durationMin, hints_used: p.hintsUsed, confidence: p.confidence, source: p.source, note: p.note });
      reconcilePlan(s);
    }),
  addProblem: (p: { leetcodeNum: number; title: string; difficulty: Difficulty; layers: PlacementLayer[]; topics: string[]; companies?: string[]; url: string; promptSummary?: string; timeComplexity?: string; spaceComplexity?: string }) =>
    mutate((s) => {
      s.problems.unshift({
        id: `lc-${p.leetcodeNum}-${uid("p").slice(2, 6)}`,
        leetcode_num: p.leetcodeNum,
        title: p.title.trim(),
        url: p.url.trim() || "https://leetcode.com/problems/",
        difficulty: p.difficulty,
        layers: p.layers.length ? p.layers : ["core_sde"],
        topics: p.topics.length ? p.topics : ["General"],
        companies: p.companies ?? [],
        status: "todo",
        time_complexity: p.timeComplexity || "—",
        space_complexity: p.spaceComplexity || "—",
        attempts: 0, independent_solves: 0, assisted_solves: 0, avg_minutes: 0, hints_used: 0, confidence: 1,
        first_solved_at: null, last_solved_at: null, mistakes: "",
        java_solution: "// Add your Java solution draft here",
        prompt_summary: p.promptSummary || "Custom added problem.",
      });
    }),
  updateProblem: (p: { problemId: string; title: string; difficulty: Difficulty; status: ProblemStatus; layers: PlacementLayer[]; topics: string[]; companies: string[]; url: string; timeComplexity: string; spaceComplexity: string; mistakes: string; javaSolution: string; promptSummary: string }) =>
    mutate((s) => {
      const prob = s.problems.find((x) => x.id === p.problemId);
      if (!prob) return;
      prob.title = p.title.trim() || prob.title;
      prob.difficulty = p.difficulty;
      prob.status = p.status;
      if (p.layers.length) prob.layers = p.layers;
      prob.topics = p.topics;
      prob.companies = p.companies;
      prob.url = p.url;
      prob.time_complexity = p.timeComplexity;
      prob.space_complexity = p.spaceComplexity;
      prob.mistakes = p.mistakes;
      prob.java_solution = p.javaSolution;
      prob.prompt_summary = p.promptSummary;
    }),
  deleteProblem: (problemId: string) =>
    mutate((s) => {
      s.problems = s.problems.filter((p) => p.id !== problemId);
      s.attempts = s.attempts.filter((a) => a.problem_id !== problemId);
      s.recall_cards = s.recall_cards.filter((c) => c.problem_id !== problemId);
      reconcilePlan(s);
    }),
  addRecallCard: (problemId: string, pattern: string, hints: string[], variationPrompt: string) =>
    mutate((s) => {
      if (s.recall_cards.some((c) => c.problem_id === problemId)) return;
      const p = s.problems.find((x) => x.id === problemId);
      if (!p) return;
      s.recall_cards.unshift({
        id: uid("rc"), problem_id: p.id, title: p.title,
        pattern: pattern || p.topics[0] || "Core Pattern", difficulty: p.difficulty, layers: p.layers,
        fsrs_difficulty: 5.0, stability_days: 1.5, retrievability: 0.72, elapsed_days: 1, interval_days: 1,
        due_date: nowDate(), overdue_days: 0, reps: 0, lapses: 0, mastery_score: 40,
        hints: hints.length ? hints : ["Identify the core constraint and brute-force bottleneck.", "What data structure removes repeated work?"],
        variation_prompt: variationPrompt || "How would this change if input were streamed?",
      });
    }),
  deleteRecallCard: (cardId: string) =>
    mutate((s) => { s.recall_cards = s.recall_cards.filter((c) => c.id !== cardId); reconcilePlan(s); }),
  updateDsaNode: (nodeId: string, status: DsaNodeStatus, masteryPct: number) =>
    mutate((s) => {
      const n = s.dsa_nodes.find((x) => x.id === nodeId);
      if (n) { n.status = status; n.mastery_pct = Math.max(0, Math.min(100, masteryPct)); }
    }),
  getRecallPreview: async (cardId: string): Promise<IntervalPreview> => {
    const card = loadState().recall_cards.find((c) => c.id === cardId);
    if (!card) return { again_days: 1, hard_days: 2, good_days: 4, easy_days: 7 };
    return {
      again_days: 1,
      hard_days: nextInterval(card, "hard", 0),
      good_days: nextInterval(card, "good", 0),
      easy_days: nextInterval(card, "easy", 0),
    };
  },
  submitRecallReview: (cardId: string, rating: RecallRating, hintsUsed: number) =>
    mutate((s) => {
      const c = s.recall_cards.find((x) => x.id === cardId);
      if (!c) return;
      const iv = nextInterval(c, rating, hintsUsed);
      const [dd, md, sf] = rating === "again" ? [0.9, -10, 0.45] : rating === "hard" ? [0.35, 3, 1.25] : rating === "good" ? [-0.15, 7, 2.05] : [-0.45, 11, 2.75];
      c.fsrs_difficulty = Math.max(1, Math.min(10, c.fsrs_difficulty + dd));
      c.stability_days = Math.max(0.8, Math.min(365, c.stability_days * Math.max(0.4, sf - Math.min(3, hintsUsed) * 0.16)));
      c.retrievability = rating === "again" ? 0.62 : rating === "hard" ? 0.88 : rating === "good" ? 0.96 : 0.99;
      c.elapsed_days = 0;
      c.interval_days = iv;
      c.overdue_days = -iv;
      c.reps += 1;
      if (rating === "again") c.lapses += 1;
      c.mastery_score = Math.max(0, Math.min(100, c.mastery_score + md - Math.min(3, hintsUsed) * 2));
      const d = new Date(); d.setDate(d.getDate() + iv);
      c.due_date = d.toISOString().slice(0, 10);
      reconcilePlan(s);
    }),
  runJavaCode: async (_code: string, _stdinData: string): Promise<JavaRunResult> => ({
    success: false, stage: "preview", stdout: "",
    stderr: "Local OpenJDK 21 execution runs inside the Windows Tauri desktop shell. Edit and save snippets here anytime.",
    exit_code: null, duration_ms: 0, timed_out: false,
  }),
  saveJavaSnippet: (id: string, code: string, stdin: string) =>
    mutate((s) => { const sn = s.java_snippets.find((x) => x.id === id); if (sn) { sn.code = code; sn.stdin = stdin; } }),
  addJavaSnippet: (title: string, category: string) =>
    mutate((s) => {
      s.java_snippets.unshift({
        id: uid("snip"), title: title.trim(), category: category.trim() || "DSA Pattern",
        code: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println(\"Hello Alpha Atlas!\");\n    }\n}\n",
        stdin: "", expected_hint: "",
      });
    }),
  deleteJavaSnippet: (snippetId: string) =>
    mutate((s) => { s.java_snippets = s.java_snippets.filter((x) => x.id !== snippetId); }),
  updateCsModuleMastery: (moduleId: string, masteryPct: number) =>
    mutate((s) => { const m = s.cs_modules.find((x) => x.id === moduleId); if (m) m.mastery_pct = masteryPct; }),
  createResumeFolder: (name: string, parentId: string | null, color: string) =>
    mutate((s) => { s.resume_folders.push({ id: uid("f"), name: name.trim(), parent_id: parentId, color: color || "indigo" }); }),
  deleteResumeFolder: (folderId: string) =>
    mutate((s) => {
      if (s.resume_docs.some((d) => d.folder_id === folderId) || s.resume_folders.some((f) => f.parent_id === folderId)) {
        throw new Error("Folder is not empty");
      }
      s.resume_folders = s.resume_folders.filter((f) => f.id !== folderId);
    }),
  importResumeFile: async (sourcePath: string, folderId: string, targetRole: string, tags?: string[]): Promise<ImportResumePayload> => {
    const imported_id = uid("doc");
    const name = sourcePath.split(/[\\/]/).pop() || "Imported_Resume.pdf";
    const ext = name.split(".").pop()?.toLowerCase() || "pdf";
    const payload = await mutate((s) => {
      s.resume_docs.unshift({
        id: imported_id, folder_id: folderId, name, ext,
        blake3_hash: `preview-${uid("h")}${uid("h")}`, size_bytes: 128000,
        local_path: null, is_imported: false, is_default: false, favorite: false, archived: false,
        tags: [...(tags ?? []), "Preview"], target_role: targetRole || "General SDE",
        updated_at: nowDate(), versions: [{ version: "v1.0", updated_at: nowDate(), blake3_hash: "preview", size_bytes: 128000, note: "Simulated browser import." }],
      });
    });
    return { payload, duplicate_hash: false, imported_id };
  },
  updateResumeDoc: (docId: string, folderId: string, targetRole: string, tags: string[], versionNote?: string) =>
    mutate((s) => {
      const d = s.resume_docs.find((x) => x.id === docId);
      if (!d) return;
      d.folder_id = folderId; d.target_role = targetRole; d.tags = tags; d.updated_at = nowDate();
      if (versionNote?.trim()) d.versions.unshift({ version: `v1.${d.versions.length}`, updated_at: nowDate(), blake3_hash: d.blake3_hash, size_bytes: d.size_bytes, note: versionNote.trim() });
    }),
  deleteResumeDoc: (docId: string) =>
    mutate((s) => {
      s.resume_docs = s.resume_docs.filter((d) => d.id !== docId);
      s.applications.forEach((a) => { if (a.resume_id === docId) a.resume_id = null; });
    }),
  toggleResumeFlag: (docId: string, flag: "default" | "favorite" | "archive") =>
    mutate((s) => {
      const doc = s.resume_docs.find((d) => d.id === docId);
      if (!doc) return;
      if (flag === "default") s.resume_docs.forEach((d) => { if (d.folder_id === doc.folder_id) d.is_default = d.id === docId; });
      if (flag === "favorite") doc.favorite = !doc.favorite;
      if (flag === "archive") doc.archived = !doc.archived;
    }),
  moveApplicationStage: (appId: string, stage: ApplicationStage) =>
    mutate((s) => { const a = s.applications.find((x) => x.id === appId); if (a) a.stage = stage; }),
  toggleAppChecklist: (appId: string, itemId: string) =>
    mutate((s) => { const i = s.applications.find((x) => x.id === appId)?.checklist.find((c) => c.id === itemId); if (i) i.done = !i.done; }),
  addAppChecklist: (appId: string, label: string) =>
    mutate((s) => { s.applications.find((x) => x.id === appId)?.checklist.push({ id: uid("chk"), label: label.trim(), done: false }); }),
  deleteAppChecklist: (appId: string, itemId: string) =>
    mutate((s) => { const a = s.applications.find((x) => x.id === appId); if (a) a.checklist = a.checklist.filter((c) => c.id !== itemId); }),
  addApplication: (p: { company: string; role: string; layer: PlacementLayer; ctcBand: string; channel: string; location?: string; deadline?: string }) =>
    mutate((s) => {
      s.applications.unshift({
        id: uid("app"), company: p.company.trim(), role: p.role.trim() || "SDE", layer: p.layer,
        stage: "saved", ctc_band: p.ctcBand.trim() || "TBD", location: p.location?.trim() || "India",
        channel: p.channel || "Off-Campus", deadline: p.deadline || null, resume_id: null, checklist: [], notes: "", focus_topics: [],
      });
    }),
  updateApplication: (p: { appId: string; company: string; role: string; layer: PlacementLayer; stage: ApplicationStage; ctcBand: string; location: string; channel: string; deadline: string | null; resumeId: string | null; notes: string; focusTopics: string[] }) =>
    mutate((s) => {
      const a = s.applications.find((x) => x.id === p.appId);
      if (!a) return;
      a.company = p.company; a.role = p.role; a.layer = p.layer; a.stage = p.stage;
      a.ctc_band = p.ctcBand; a.location = p.location; a.channel = p.channel;
      a.deadline = p.deadline || null; a.resume_id = p.resumeId || null; a.notes = p.notes; a.focus_topics = p.focusTopics;
    }),
  deleteApplication: (appId: string) =>
    mutate((s) => { s.applications = s.applications.filter((a) => a.id !== appId); }),
  upsertNote: (p: { id: string | null; title: string; category: string; content: string; tags: string[]; linkedProblems?: string[]; linkedCompanies?: string[] }) =>
    mutate((s) => {
      if (p.id) {
        const n = s.notes.find((x) => x.id === p.id);
        if (n) {
          n.title = p.title; n.category = p.category; n.content = p.content; n.tags = p.tags;
          if (p.linkedProblems) n.linked_problems = p.linkedProblems;
          if (p.linkedCompanies) n.linked_companies = p.linkedCompanies;
          n.updated_at = nowDate();
        }
      } else {
        s.notes.unshift({
          id: uid("note"), title: p.title || "Untitled Note", category: p.category, content: p.content, tags: p.tags,
          favorite: false, linked_problems: p.linkedProblems ?? [], linked_topics: [], linked_companies: p.linkedCompanies ?? [], updated_at: nowDate(),
        });
      }
    }),
  toggleNoteFavorite: (noteId: string) =>
    mutate((s) => { const n = s.notes.find((x) => x.id === noteId); if (n) n.favorite = !n.favorite; }),
  deleteNote: (noteId: string) =>
    mutate((s) => { s.notes = s.notes.filter((n) => n.id !== noteId); }),
  updateCloudUrl: (url: string) => mutate((s) => { s.settings.alpha_cloud_url = url.trim(); }),
  resetWorkspaceSeed: async () => { const s = createSeed(); saveState(s); return payloadOf(s); },
  exportSnapshotJson: async () => JSON.stringify(loadState(), null, 2),
  importSnapshotJson: async (json: string) => {
    const parsed = JSON.parse(json) as WorkspaceState;
    saveState(parsed);
    return payloadOf(parsed);
  },
};
