import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "../lib/api";
import { formatMath } from "../lib/format";
import { CodeBlock } from "./CodeBlock";

export interface AlgoStep {
  label: string;
  explanation: string;
  comparison?: string;
  metrics: [string, string][];
  array?: (number | string)[];
  pointers?: { index: number; tag: string; color: string }[];
  range?: [number, number];
  dimmed?: number[];
  highlight?: number[];
  matched?: number[];
  codeLines?: number[];
}

export interface ConceptLesson {
  id: string;
  chapter: string;
  title: string;
  pattern: string;
  summary: string;
  timeComplexity: string;
  spaceComplexity: string;
  whenToUse: string[];
  whenNotToUse: string[];
  mistakes: string[];
  javaCode: string;
  steps: AlgoStep[];
}

export const CONCEPT_LESSONS: Record<string, ConceptLesson> = {
  "two-pointers": {
    id: "two-pointers",
    chapter: "CHAPTER 04",
    title: "Two Pointers",
    pattern: "Opposite Direction Pattern",
    summary: "Move left and right pointers monotonically to eliminate impossible pairs in O(n) instead of checking all O(n²) combinations.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    whenToUse: [
      "Sorted array pair or triplet target sums (Two Sum II, 3Sum).",
      "In-place partitioning, reversals, or palindrome validation.",
      "Maximizing or constraining area between two boundaries.",
    ],
    whenNotToUse: [
      "Unsorted arrays where original indices must be preserved (use HashMap).",
      "When moving a pointer does not strictly narrow the answer space.",
    ],
    mistakes: [
      "Forgetting to sort before running opposite-direction pointers on triplets.",
      "Skipping duplicate checks incorrectly, causing repeated answers.",
    ],
    javaCode: `public int[] twoSumSorted(int[] nums, int target) {
    int l = 0, r = nums.length - 1;
    while (l < r) {
        int sum = nums[l] + nums[r];
        if (sum == target) return new int[]{l + 1, r + 1};
        if (sum < target) l++;   // need larger sum
        else r--;                // need smaller sum
    }
    return new int[]{};
}`,
    steps: [
      {
        array: [1, 2, 3, 4, 6, 8],
        pointers: [
          { index: 0, tag: "L", color: "var(--info)" },
          { index: 5, tag: "R", color: "var(--accent)" },
        ],
        comparison: "1 + 8 = 9  <  10",
        label: "Compare endpoints",
        explanation: "Sum is 9, which is smaller than target 10. Moving R left can only shrink the sum, so advance L right.",
        metrics: [["Sum", "9"], ["Target", "10"], ["Action", "l++"]],
        codeLines: [4, 6],
      },
      {
        array: [1, 2, 3, 4, 6, 8],
        pointers: [
          { index: 1, tag: "L", color: "var(--info)" },
          { index: 5, tag: "R", color: "var(--accent)" },
        ],
        dimmed: [0],
        comparison: "2 + 8 = 10  ==  10",
        label: "Exact match found",
        explanation: "Index 0 is ruled out. Now 2 + 8 = 10 matches target exactly — return [2, 6] (1-indexed).",
        metrics: [["Sum", "10"], ["Target", "10"], ["Result", "FOUND"]],
        matched: [1, 5],
        codeLines: [5],
      },
      {
        array: [1, 2, 3, 4, 6, 8],
        pointers: [
          { index: 1, tag: "L", color: "var(--success)" },
          { index: 5, tag: "R", color: "var(--success)" },
        ],
        dimmed: [0],
        comparison: "Eliminated all O(n²) pairs",
        label: "Why this runs in O(n)",
        explanation: "Every iteration moves L forward or R backward, so they meet in at most n − 1 steps with O(1) extra space.",
        metrics: [["Steps", "≤ n"], ["Time", "O(n)"], ["Space", "O(1)"]],
        matched: [1, 5],
        codeLines: [3, 6, 7],
      },
    ],
  },
  "sliding-window": {
    id: "sliding-window",
    chapter: "CHAPTER 05",
    title: "Sliding Window",
    pattern: "Variable-Size Unique Window",
    summary: "Expand the right boundary to include elements and shrink the left boundary only when the window invariant breaks.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(k)",
    whenToUse: [
      "Contiguous subarrays or substrings optimizing length, sum, or count.",
      "Constraint changes monotonically when expanding or shrinking.",
    ],
    whenNotToUse: [
      "Subarray sum with negative numbers (use Prefix Sum + HashMap).",
      "Non-contiguous subsequences.",
    ],
    mistakes: [
      "Moving left pointer backward on a stale index — clamp left = Math.max(left, last[c] + 1).",
      "Updating best length before restoring the window invariant.",
    ],
    javaCode: `public int longestUnique(String s) {
    int[] last = new int[128];
    Arrays.fill(last, -1);
    int l = 0, best = 0;
    for (int r = 0; r < s.length(); r++) {
        char c = s.charAt(r);
        l = Math.max(l, last[c] + 1);
        last[c] = r;
        best = Math.max(best, r - l + 1);
    }
    return best;
}`,
    steps: [
      {
        array: ["a", "b", "c", "a", "b", "c"],
        pointers: [
          { index: 0, tag: "L", color: "var(--info)" },
          { index: 0, tag: "R", color: "var(--accent)" },
        ],
        range: [0, 0],
        comparison: "window = \"a\" (unique)",
        label: "Start window at 'a'",
        explanation: "Expand R to index 0. Window [\"a\"] has all unique characters, so best length becomes 1.",
        metrics: [["Window", "\"a\""], ["Len", "1"], ["Best", "1"]],
        codeLines: [5, 8, 9],
      },
      {
        array: ["a", "b", "c", "a", "b", "c"],
        pointers: [
          { index: 0, tag: "L", color: "var(--info)" },
          { index: 2, tag: "R", color: "var(--accent)" },
        ],
        range: [0, 2],
        comparison: "window = \"abc\" (len 3)",
        label: "Expand to \"abc\"",
        explanation: "Characters 'b' and 'c' are unseen inside the window. Best length grows to 3.",
        metrics: [["Window", "\"abc\""], ["Len", "3"], ["Best", "3"]],
        matched: [0, 1, 2],
        codeLines: [6, 8, 9],
      },
      {
        array: ["a", "b", "c", "a", "b", "c"],
        pointers: [
          { index: 1, tag: "L", color: "var(--info)" },
          { index: 3, tag: "R", color: "var(--accent)" },
        ],
        range: [1, 3],
        dimmed: [0],
        highlight: [3],
        comparison: "duplicate 'a' → jump L to 1",
        label: "Jump L past stale duplicate",
        explanation: "'a' was last seen at index 0. Jump L = max(0, 0 + 1) = 1. Window is now \"bca\" (len 3).",
        metrics: [["Window", "\"bca\""], ["Len", "3"], ["Best", "3"]],
        codeLines: [7, 8],
      },
    ],
  },
  "binary-search": {
    id: "binary-search",
    chapter: "CHAPTER 06",
    title: "Binary Search",
    pattern: "Halving Monotonic Search Space",
    summary: "Discard half the search space each step whenever sorted order or a monotonic predicate holds.",
    timeComplexity: "O(log n)",
    spaceComplexity: "O(1)",
    whenToUse: [
      "Searching in sorted or rotated-sorted arrays.",
      "Minimizing/maximizing a feasible answer (Binary Search on Answer).",
    ],
    whenNotToUse: [
      "Unsorted inputs without a monotonic predicate.",
      "Linked lists without O(1) random access.",
    ],
    mistakes: [
      "Integer overflow in (l + r) / 2 — always write l + (r - l) / 2.",
      "Infinite loops caused by updating l = mid instead of mid + 1.",
    ],
    javaCode: `public int binarySearch(int[] nums, int target) {
    int l = 0, r = nums.length - 1;
    while (l <= r) {
        int mid = l + (r - l) / 2;
        if (nums[mid] == target) return mid;
        if (nums[mid] < target) l = mid + 1;
        else r = mid - 1;
    }
    return -1;
}`,
    steps: [
      {
        array: [2, 5, 8, 12, 16, 23, 38],
        pointers: [
          { index: 0, tag: "L", color: "var(--info)" },
          { index: 3, tag: "M", color: "var(--warning)" },
          { index: 6, tag: "R", color: "var(--accent)" },
        ],
        range: [0, 6],
        comparison: "12  <  23  →  discard left half",
        label: "Probe middle element (12)",
        explanation: "Target = 23. Mid index 3 holds 12 < 23, so discard [0..3] and move L = mid + 1 = 4.",
        metrics: [["Mid", "12"], ["Target", "23"], ["Action", "l = m + 1"]],
        codeLines: [4, 6],
      },
      {
        array: [2, 5, 8, 12, 16, 23, 38],
        pointers: [
          { index: 4, tag: "L", color: "var(--info)" },
          { index: 5, tag: "M", color: "var(--success)" },
          { index: 6, tag: "R", color: "var(--accent)" },
        ],
        range: [4, 6],
        dimmed: [0, 1, 2, 3],
        matched: [5],
        comparison: "23  ==  23  →  FOUND",
        label: "Target found at index 5",
        explanation: "Mid index 5 holds 23 == target. Discarded half the array and solved in 2 comparisons.",
        metrics: [["Mid", "23"], ["Target", "23"], ["Result", "idx 5"]],
        codeLines: [4, 5],
      },
    ],
  },
  "arrays-hashing": {
    id: "arrays-hashing",
    chapter: "CHAPTER 02",
    title: "Arrays & Hashing",
    pattern: "Complement HashMap Lookup",
    summary: "Trade O(n) extra space for O(1) average lookup to eliminate nested scanning loops.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
    whenToUse: ["Frequency counting, duplicate detection, complement lookup, grouping by key."],
    whenNotToUse: ["When strict O(1) space is mandatory on sorted data (use Two Pointers)."],
    mistakes: ["Checking the same index twice by inserting into the map before lookup."],
    javaCode: `Map<Integer, Integer> seen = new HashMap<>();
for (int i = 0; i < nums.length; i++) {
    int need = target - nums[i];
    if (seen.containsKey(need))
        return new int[]{seen.get(need), i};
    seen.put(nums[i], i);
}`,
    steps: [
      {
        array: [2, 7, 11, 15],
        pointers: [{ index: 0, tag: "i", color: "var(--accent)" }],
        highlight: [0],
        comparison: "need = 9 − 2 = 7 (miss)",
        label: "Visit 2 — store complement",
        explanation: "Complement 7 is not in HashMap yet. Record {2: 0} and move to index 1.",
        metrics: [["Need", "7"], ["Map", "{2:0}"], ["Action", "put"]],
        codeLines: [3, 6],
      },
      {
        array: [2, 7, 11, 15],
        pointers: [{ index: 1, tag: "i", color: "var(--success)" }],
        matched: [0, 1],
        comparison: "need = 9 − 7 = 2 (HIT idx 0)",
        label: "Visit 7 — match found",
        explanation: "Complement 2 exists at index 0. Return [0, 1] in a single O(n) pass.",
        metrics: [["Need", "2"], ["Hit", "idx 0"], ["Return", "[0, 1]"]],
        codeLines: [3, 4, 5],
      },
    ],
  },
  "stack-queue": {
    id: "stack-queue",
    chapter: "CHAPTER 07",
    title: "Stacks & Queues",
    pattern: "Monotonic Stack (Next Greater)",
    summary: "Maintain a decreasing stack of indices so each element is pushed and popped at most once in O(n).",
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
    whenToUse: [
      "Balanced parentheses, expression evaluation, undo history.",
      "Next greater/smaller element, daily temperatures, histogram area.",
    ],
    whenNotToUse: ["Random index lookups or unsorted two-sum pairs (use HashMap)."],
    mistakes: [
      "Using legacy synchronized java.util.Stack instead of ArrayDeque.",
      "Forgetting to check !st.isEmpty() before peek()/pop().",
    ],
    javaCode: `public int[] nextGreater(int[] nums) {
    int[] res = new int[nums.length];
    Arrays.fill(res, -1);
    Deque<Integer> st = new ArrayDeque<>();
    for (int i = 0; i < nums.length; i++) {
        while (!st.isEmpty() && nums[i] > nums[st.peek()]) {
            res[st.pop()] = nums[i];
        }
        st.push(i);
    }
    return res;
}`,
    steps: [
      {
        array: [2, 1, 5, 3, 6],
        pointers: [{ index: 0, tag: "i", color: "var(--accent)" }],
        highlight: [0],
        comparison: "stack empty → push 0",
        label: "Push index 0 (val 2)",
        explanation: "Stack is empty, push index 0 and wait for a larger value to resolve it.",
        metrics: [["Stack", "[2]"], ["Popped", "none"], ["Action", "push 0"]],
        codeLines: [5, 9],
      },
      {
        array: [2, 1, 5, 3, 6],
        pointers: [{ index: 1, tag: "i", color: "var(--accent)" }],
        highlight: [1],
        comparison: "1 ≤ 2 → push 1",
        label: "Monotonic order holds",
        explanation: "1 is not greater than stack top 2, so decreasing invariant stays valid.",
        metrics: [["Stack", "[2,1]"], ["Popped", "none"], ["Action", "push 1"]],
        codeLines: [6, 9],
      },
      {
        array: [2, 1, 5, 3, 6],
        pointers: [{ index: 2, tag: "i", color: "var(--success)" }],
        matched: [0, 1, 2],
        comparison: "5 > 1 and 5 > 2 → pop both",
        label: "5 resolves indices 1 and 0",
        explanation: "NGE[1] = 5 and NGE[0] = 5. Push 5. Total pops across loop never exceed n.",
        metrics: [["Stack", "[5]"], ["Resolved", "0,1 → 5"], ["Time", "O(n)"]],
        codeLines: [6, 7, 9],
      },
    ],
  },
  "linked-list": {
    id: "linked-list",
    chapter: "CHAPTER 08",
    title: "Linked Lists",
    pattern: "In-Place Pointer Reversal",
    summary: "Track prev, cur, and next to flip links in O(n) time and O(1) space without losing the tail.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    whenToUse: [
      "Reversal, Floyd cycle detection, middle node, merging sorted lists.",
      "O(1) LRU Cache with doubly linked list + HashMap.",
    ],
    whenNotToUse: ["Algorithms needing O(1) random access or binary search."],
    mistakes: [
      "Overwriting cur.next before saving ListNode next = cur.next.",
      "Skipping a dummy sentinel head when the head node may change.",
    ],
    javaCode: `public ListNode reverse(ListNode head) {
    ListNode prev = null, cur = head;
    while (cur != null) {
        ListNode next = cur.next; // save tail
        cur.next = prev;          // flip pointer
        prev = cur;
        cur = next;
    }
    return prev;
}`,
    steps: [
      {
        array: ["1→", "2→", "3→", "4→"],
        pointers: [{ index: 0, tag: "cur", color: "var(--accent)" }],
        highlight: [0],
        comparison: "save next=2, 1.next = null",
        label: "Flip node 1",
        explanation: "Save next = 2 before rewiring 1.next to null (prev). Advance prev = 1, cur = 2.",
        metrics: [["prev", "null"], ["cur", "1"], ["next", "2"]],
        codeLines: [4, 5, 6, 7],
      },
      {
        array: ["←1", "2→", "3→", "4→"],
        pointers: [
          { index: 0, tag: "P", color: "var(--info)" },
          { index: 1, tag: "C", color: "var(--accent)" },
        ],
        matched: [0, 1],
        comparison: "2.next = 1 (reversed prefix: 2→1)",
        label: "Flip node 2 → 1",
        explanation: "Save next = 3, point node 2 back to 1, then step both pointers forward.",
        metrics: [["prev", "1"], ["cur", "2"], ["Reversed", "2→1"]],
        codeLines: [5, 6, 7],
      },
      {
        array: ["←1", "←2", "←3", "←4"],
        pointers: [{ index: 3, tag: "HEAD", color: "var(--success)" }],
        matched: [0, 1, 2, 3],
        comparison: "cur == null → return prev (4)",
        label: "Reversal complete",
        explanation: "All pointers flipped in-place. Return node 4 as the new head: 4→3→2→1→null.",
        metrics: [["Head", "4"], ["Time", "O(n)"], ["Space", "O(1)"]],
        codeLines: [9],
      },
    ],
  },
  trees: {
    id: "trees",
    chapter: "CHAPTER 10",
    title: "Trees & BST",
    pattern: "Recursive Post-Order Return",
    summary: "Define precisely what each recursive call returns to its parent from left and right subtrees.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(h)",
    whenToUse: [
      "Height, diameter, balanced check, Lowest Common Ancestor (LCA).",
      "BST range validation using (min, max) bounds passed downward.",
    ],
    whenNotToUse: ["Shortest unweighted path in a cyclic graph (use BFS with visited set)."],
    mistakes: ["Checking only immediate parent in BST validation instead of ancestor bounds."],
    javaCode: `public TreeNode lca(TreeNode root, TreeNode p, TreeNode q) {
    if (root == null || root == p || root == q) return root;
    TreeNode l = lca(root.left, p, q);
    TreeNode r = lca(root.right, p, q);
    return (l != null && r != null) ? root : (l != null ? l : r);
}`,
    steps: [
      {
        array: [3, 5, 1, 6, 2, 0, 8],
        pointers: [
          { index: 0, tag: "root", color: "var(--info)" },
          { index: 1, tag: "p", color: "var(--accent)" },
          { index: 2, tag: "q", color: "var(--accent)" },
        ],
        highlight: [1, 2],
        comparison: "left → 5, right → 1",
        label: "Search both subtrees",
        explanation: "From root 3, recurse into left (finds 5) and right (finds 1).",
        metrics: [["Left", "hit 5"], ["Right", "hit 1"], ["Root", "3"]],
        codeLines: [3, 4],
      },
      {
        array: [3, 5, 1, 6, 2, 0, 8],
        pointers: [{ index: 0, tag: "LCA", color: "var(--success)" }],
        matched: [0],
        comparison: "l != null && r != null → return 3",
        label: "Split point is LCA",
        explanation: "Both branches returned non-null, proving node 3 is the lowest common ancestor.",
        metrics: [["Answer", "3"], ["Time", "O(n)"], ["Space", "O(h)"]],
        codeLines: [5],
      },
    ],
  },
  graphs: {
    id: "graphs",
    chapter: "CHAPTER 12",
    title: "Graphs & BFS/DFS",
    pattern: "Layer-by-Layer BFS Queue",
    summary: "Explore vertices in distance order with a Queue. Always mark visited on enqueue to prevent duplicates.",
    timeComplexity: "O(V + E)",
    spaceComplexity: "O(V)",
    whenToUse: [
      "Connected components (islands), shortest path in unweighted graphs.",
      "Topological sort (Kahn's BFS) and dependency ordering.",
    ],
    whenNotToUse: ["Weighted shortest paths with positive edges (use Dijkstra's min-heap)."],
    mistakes: [
      "Marking visited when dequeuing instead of when enqueuing.",
      "Forgetting outer loop for disconnected components.",
    ],
    javaCode: `Queue<int[]> q = new ArrayDeque<>();
q.offer(new int[]{sr, sc});
visited[sr][sc] = true;
while (!q.isEmpty()) {
    int[] cur = q.poll();
    for (int[] d : DIRS) {
        int nr = cur[0] + d[0], nc = cur[1] + d[1];
        if (inBounds(nr, nc) && !visited[nr][nc]) {
            visited[nr][nc] = true;
            q.offer(new int[]{nr, nc});
        }
    }
}`,
    steps: [
      {
        array: ["S", "1", "1", "0", "T"],
        pointers: [{ index: 0, tag: "Q", color: "var(--info)" }],
        highlight: [0],
        comparison: "enqueue S, mark visited[S] = true",
        label: "Seed BFS queue",
        explanation: "Enqueue source S at distance 0 and mark visited immediately.",
        metrics: [["Queue", "[S]"], ["Visited", "1"], ["Dist", "0"]],
        codeLines: [1, 2, 3],
      },
      {
        array: ["S", "1", "1", "0", "T"],
        pointers: [
          { index: 1, tag: "d1", color: "var(--accent)" },
          { index: 2, tag: "d2", color: "var(--accent)" },
        ],
        dimmed: [3],
        matched: [0, 1, 2],
        comparison: "skip blocked '0' · visit each once",
        label: "Expand reachable frontier",
        explanation: "Skip blocked cell '0'. Each reachable node enters the queue exactly once.",
        metrics: [["Expanded", "1→1"], ["Time", "O(V + E)"], ["Space", "O(V)"]],
        codeLines: [8, 9, 10],
      },
    ],
  },
  dp: {
    id: "dp",
    chapter: "CHAPTER 14",
    title: "Dynamic Programming",
    pattern: "Bottom-Up 1D Transition (Coin Change)",
    summary: "Cache optimal answers to smaller subproblems in dp[] so overlapping work runs once.",
    timeComplexity: "O(n · amt)",
    spaceComplexity: "O(amt)",
    whenToUse: [
      "Optimal substructure + overlapping subproblems (min/max/count ways).",
      "Knapsack, house robber, LIS, edit distance, grid paths.",
    ],
    whenNotToUse: ["When a greedy proof already guarantees global optimality."],
    mistakes: ["Initializing sentinel to Integer.MAX_VALUE and overflowing on dp[x] + 1."],
    javaCode: `int[] dp = new int[amount + 1];
Arrays.fill(dp, amount + 1);
dp[0] = 0;
for (int a = 1; a <= amount; a++) {
    for (int c : coins) {
        if (a >= c)
            dp[a] = Math.min(dp[a], dp[a - c] + 1);
    }
}
return dp[amount] > amount ? -1 : dp[amount];`,
    steps: [
      {
        array: [0, "∞", "∞", "∞", "∞", "∞"],
        pointers: [{ index: 0, tag: "base", color: "var(--success)" }],
        matched: [0],
        comparison: "dp[0] = 0 · coins = [1, 3, 4]",
        label: "Initialize base case",
        explanation: "Zero coins needed for amount 0. Fill remaining entries with sentinel amount + 1.",
        metrics: [["dp[0]", "0"], ["Coins", "1,3,4"], ["Target", "5"]],
        codeLines: [1, 2, 3],
      },
      {
        array: [0, 1, 2, 1, 1, "∞"],
        pointers: [
          { index: 3, tag: "c=3", color: "var(--info)" },
          { index: 4, tag: "c=4", color: "var(--info)" },
        ],
        highlight: [3, 4],
        comparison: "dp[3] = 1, dp[4] = 1",
        label: "Build subproblems 1..4",
        explanation: "Transition each amount from smaller optimal states using available coins.",
        metrics: [["dp[3]", "1"], ["dp[4]", "1"], ["State", "fill"]],
        codeLines: [4, 6, 7],
      },
      {
        array: [0, 1, 2, 1, 1, 2],
        pointers: [{ index: 5, tag: "ans", color: "var(--success)" }],
        matched: [1, 4, 5],
        comparison: "dp[5] = min(dp[4], dp[2], dp[1]) + 1 = 2",
        label: "Compute dp[5] = 2",
        explanation: "Optimal solution uses 2 coins: 4 + 1 = 5.",
        metrics: [["dp[5]", "2"], ["Coins", "4 + 1"], ["Time", "O(n · amt)"]],
        codeLines: [7, 10],
      },
    ],
  },
};

const LESSON_ALIASES: Record<string, string> = {
  "java-basics": "arrays-hashing",
  intervals: "two-pointers",
  heaps: "arrays-hashing",
  tries: "arrays-hashing",
};

export function resolveLesson(nodeId?: string): ConceptLesson {
  if (nodeId && CONCEPT_LESSONS[nodeId]) return CONCEPT_LESSONS[nodeId];
  if (nodeId && LESSON_ALIASES[nodeId] && CONCEPT_LESSONS[LESSON_ALIASES[nodeId]]) {
    return CONCEPT_LESSONS[LESSON_ALIASES[nodeId]];
  }
  return CONCEPT_LESSONS["two-pointers"];
}

export function hasExactLesson(nodeId?: string): boolean {
  return Boolean(nodeId && CONCEPT_LESSONS[nodeId]);
}

function VisualizerStage({
  lesson,
  step,
  compact,
}: {
  lesson: ConceptLesson;
  step: AlgoStep;
  compact?: boolean;
}) {
  const arr = step.array ?? [];
  const ptrs = step.pointers ?? [];
  const pairStart = ptrs.length >= 2 ? Math.min(...ptrs.map((p) => p.index)) : -1;
  const pairEnd = ptrs.length >= 2 ? Math.max(...ptrs.map((p) => p.index)) : -1;

  return (
    <div className="surface-stage overflow-hidden rounded-[var(--radius-md)] px-3 py-3 sm:px-5 sm:py-3.5">
      {/* Live Comparison Readout Pill */}
      {step.comparison && (
        <div className="mb-2 flex justify-center">
          <span
            className="num inline-flex max-w-full items-center gap-2 truncate rounded-full border border-[var(--border-subtle)] px-3 py-1 font-mono text-[12px] font-medium"
            style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}
          >
            {formatMath(step.comparison)}
          </span>
        </div>
      )}

      {/* Responsive Array Row with Animated Pointer Indicators */}
      <div className="flex flex-col items-center">
        <div className="flex w-full max-w-full items-end justify-center gap-1.5 overflow-x-auto pb-1 no-scrollbar sm:gap-2.5 md:gap-3">
          {arr.map((val, i) => {
            const cellPtrs = ptrs.filter((p) => p.index === i);
            const inRange = step.range && i >= step.range[0] && i <= step.range[1];
            const isMatched = step.matched?.includes(i);
            const isHighlight = step.highlight?.includes(i);
            const isDimmed = step.dimmed?.includes(i);
            const primaryPtr = cellPtrs[0];

            const borderColor = isMatched
              ? "var(--success)"
              : isHighlight
                ? "var(--warning)"
                : primaryPtr
                  ? primaryPtr.color
                  : inRange
                    ? "var(--info)"
                    : "var(--border-default)";

            const bgColor = isMatched
              ? "var(--success-soft)"
              : isHighlight
                ? "var(--warning-soft)"
                : inRange
                  ? "var(--info-soft)"
                  : primaryPtr
                    ? "var(--bg-elevated)"
                    : "var(--bg-surface)";

            return (
              <motion.div
                key={i}
                layout
                initial={false}
                animate={{
                  opacity: isDimmed ? 0.34 : 1,
                  scale: isMatched || isHighlight ? 1.04 : 1,
                }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex shrink-0 flex-col items-center gap-1.5"
              >
                {/* Pointer Label Badge */}
                <div className="flex h-6 items-end justify-center">
                  {cellPtrs.length > 0 && (
                    <div className="flex items-center gap-1">
                      {cellPtrs.map((p) => (
                        <span
                          key={p.tag}
                          className="rounded-[4px] px-1.5 py-[2px] font-mono text-[10px] font-bold leading-none sm:text-[11px]"
                          style={{
                            background: `color-mix(in srgb, ${p.color} 18%, transparent)`,
                            color: p.color,
                            border: `1px solid color-mix(in srgb, ${p.color} 45%, transparent)`,
                          }}
                        >
                          {p.tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Cell */}
                <div
                  className={cn(
                    "num relative flex items-center justify-center rounded-[var(--radius-sm)] border-[1.5px] font-mono font-semibold transition-colors duration-200",
                    compact
                      ? "h-10 w-10 text-[14px] sm:h-11 sm:w-11"
                      : "h-11 w-11 text-[14.5px] sm:h-14 sm:w-14 sm:text-[16.5px] md:h-[60px] md:w-[60px] md:text-[18px]"
                  )}
                  style={{
                    borderColor,
                    background: bgColor,
                    color: isDimmed ? "var(--text-muted)" : "var(--text-primary)",
                  }}
                >
                  {val}
                </div>

                {/* Index */}
                <span className="num font-mono text-[10.5px] text-[var(--text-muted)]">
                  {i}
                </span>
              </motion.div>
            );
          })}
        </div>

        {/* Visual Bracket Hint for Paired Pointers */}
        {pairStart >= 0 && pairEnd > pairStart && arr.length <= 7 && (
          <div className="mt-1 flex w-full max-w-[440px] items-center gap-2 px-4 text-[10.5px] font-mono text-[var(--text-muted)]">
            <span className="h-[1px] flex-1 bg-[var(--border-default)]" />
            <span>span [{pairStart}..{pairEnd}]</span>
            <span className="h-[1px] flex-1 bg-[var(--border-default)]" />
          </div>
        )}
      </div>

      {/* Variables / Metrics Strip */}
      <div className="mt-3.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 border-t border-[var(--border-hairline)] pt-3 text-[12.5px]">
        {step.metrics.map(([k, v]) => (
          <span key={k} className="num inline-flex items-center gap-1.5">
            <span className="text-[var(--text-muted)]">{k}</span>
            <strong className="font-mono font-semibold text-[var(--text-primary)]">
              {formatMath(v)}
            </strong>
          </span>
        ))}
        <span className="num inline-flex items-center gap-1.5">
          <span className="text-[var(--text-muted)]">Time</span>
          <strong className="font-mono font-semibold" style={{ color: "var(--success)" }}>
            {formatMath(lesson.timeComplexity)}
          </strong>
        </span>
      </div>
    </div>
  );
}

export function ConceptVisualizer({
  lesson,
  onOpenCode,
  compact = false,
}: {
  lesson: ConceptLesson;
  onOpenCode?: () => void;
  compact?: boolean;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<"visual" | "code" | "guide">("visual");
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [lesson.id]);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setStepIdx((cur) => {
        if (cur >= lesson.steps.length - 1) {
          setPlaying(false);
          return cur;
        }
        return cur + 1;
      });
    }, 1750);
    return () => window.clearInterval(t);
  }, [playing, lesson.steps.length]);

  const step = lesson.steps[stepIdx] ?? lesson.steps[0];
  const tabs: { id: "visual" | "code" | "guide"; label: string }[] = [
    { id: "visual", label: "Visual" },
    { id: "code", label: "Code" },
    { id: "guide", label: "Guide" },
  ];

  const renderControls = () => (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={stepIdx === 0}
          onClick={() => { setPlaying(false); setStepIdx((i) => Math.max(0, i - 1)); }}
          className="btn-secondary h-8 px-2.5 text-[12.5px]"
          aria-label="Previous step"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Prev</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (stepIdx >= lesson.steps.length - 1) setStepIdx(0);
            setPlaying((p) => !p);
          }}
          className="btn-primary h-8 px-3.5 text-[12.5px]"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
          <span>{playing ? "Pause" : stepIdx >= lesson.steps.length - 1 ? "Replay" : "Play"}</span>
        </button>
        <button
          type="button"
          disabled={stepIdx >= lesson.steps.length - 1}
          onClick={() => { setPlaying(false); setStepIdx((i) => Math.min(lesson.steps.length - 1, i + 1)); }}
          className="btn-secondary h-8 px-2.5 text-[12.5px]"
          aria-label="Next step"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => { setPlaying(false); setStepIdx(0); }}
          aria-label="Reset visualization"
          title="Reset"
          className="btn-ghost h-8 w-8 p-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Interactive Step Scrubber */}
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1" role="tablist" aria-label="Algorithm steps">
          {lesson.steps.map((s, i) => (
            <button
              key={s.label}
              type="button"
              role="tab"
              aria-selected={i === stepIdx}
              aria-label={`Step ${i + 1}: ${s.label}`}
              onClick={() => { setPlaying(false); setStepIdx(i); }}
              className="h-1.5 rounded-full transition-all duration-200"
              style={{
                width: i === stepIdx ? 20 : 8,
                background: i === stepIdx ? "var(--accent)" : i < stepIdx ? "var(--success)" : "var(--border-strong)",
              }}
            />
          ))}
        </div>
        {onOpenCode && !compact && (
          <button
            type="button"
            onClick={onOpenCode}
            className="hidden text-[12px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--info)] sm:inline"
          >
            Java Studio →
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <section className="surface-tonal overflow-hidden rounded-[var(--radius-lg)]">
        {/* Clean Header Bar with Segmented Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5" style={{ borderBottom: "1px solid var(--border-hairline)" }}>
          <div className="min-w-0">
            <h2 className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
              Interactive Dry Run
              <span className="ml-2 hidden font-normal text-[var(--text-muted)] sm:inline">
                · {lesson.pattern}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              className="flex items-center rounded-[var(--radius-sm)] p-0.5 text-[12px]"
              style={{ background: "var(--bg-secondary)" }}
              role="tablist"
            >
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(t.id)}
                    className={cn(
                      "relative rounded-[var(--radius-xs)] px-2.5 py-1 font-medium transition-colors",
                      active ? "text-[var(--text-primary)]" : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId={`viz-tab-${lesson.id}-${compact ? "c" : "m"}`}
                        transition={{ type: "spring", stiffness: 500, damping: 38 }}
                        className="absolute inset-0 rounded-[var(--radius-xs)]"
                        style={{ background: "var(--bg-elevated)", boxShadow: "var(--shadow-subtle)" }}
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {!compact && (
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                aria-label="Fullscreen visualization"
                title="Fullscreen"
                className="btn-ghost hidden h-7 w-7 p-0 sm:inline-flex"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        {tab === "visual" ? (
          <div className="p-3.5 sm:p-4">
            <VisualizerStage lesson={lesson} step={step} compact={compact} />

            {/* Step Narrative */}
            <div className="mt-3 flex flex-col gap-0.5 px-0.5">
              <div className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                <span className="num mr-1.5 font-mono text-[12px]" style={{ color: "var(--accent)" }}>
                  {stepIdx + 1}/{lesson.steps.length}
                </span>
                {step.label}
              </div>
              <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                {formatMath(step.explanation)}
              </p>
            </div>

            {renderControls()}
          </div>
        ) : tab === "code" ? (
          <div className="p-3.5 sm:p-4">
            <CodeBlock
              code={lesson.javaCode}
              label={`${lesson.title}.java`}
              meta={`Time ${formatMath(lesson.timeComplexity)} · Space ${formatMath(lesson.spaceComplexity)}`}
              highlightLines={step.codeLines ?? []}
              compact={compact}
            />
            <p className="mt-2.5 text-[12px] text-[var(--text-muted)]">
              Highlighted lines match step {stepIdx + 1}: <strong className="text-[var(--text-secondary)]">{step.label}</strong>
            </p>
          </div>
        ) : (
          <div className={cn("grid grid-cols-1 gap-4 p-4 sm:p-5", !compact && "md:grid-cols-3")}>
            <div>
              <div className="mb-1.5 text-[12px] font-semibold" style={{ color: "var(--success)" }}>
                When to use
              </div>
              <ul className="space-y-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {lesson.whenToUse.map((item) => <li key={item}>• {formatMath(item)}</li>)}
              </ul>
            </div>
            <div>
              <div className="mb-1.5 text-[12px] font-semibold" style={{ color: "var(--info)" }}>
                When not to use
              </div>
              <ul className="space-y-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {lesson.whenNotToUse.map((item) => <li key={item}>• {formatMath(item)}</li>)}
              </ul>
            </div>
            <div>
              <div className="mb-1.5 text-[12px] font-semibold" style={{ color: "var(--warning)" }}>
                Common mistakes
              </div>
              <ul className="space-y-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                {lesson.mistakes.map((item) => <li key={item}>• {formatMath(item)}</li>)}
              </ul>
            </div>
          </div>
        )}
      </section>

      {/* Fullscreen Synchronized Visualization + Code Dialog */}
      <Dialog.Root open={fullscreen} onOpenChange={setFullscreen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[var(--z-dialog)]" style={{ background: "var(--bg-overlay)" }} />
          <Dialog.Content className="surface-overlay fixed inset-4 z-[var(--z-dialog)] mx-auto flex max-w-5xl flex-col overflow-hidden rounded-[var(--radius-xl)] sm:inset-8">
            <div className="divider-b flex items-center justify-between px-5 py-3.5">
              <div>
                <Dialog.Title className="text-[16px] font-semibold text-[var(--text-primary)]">
                  {lesson.title} — {lesson.pattern}
                </Dialog.Title>
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Synchronized visual dry run and Java implementation
                </p>
              </div>
              <Dialog.Close asChild>
                <button type="button" className="btn-ghost h-8 w-8 p-0" aria-label="Close fullscreen">
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-2">
              <div className="flex flex-col justify-between gap-4">
                <VisualizerStage lesson={lesson} step={step} />
                <div>
                  <div className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                    Step {stepIdx + 1}/{lesson.steps.length}: {step.label}
                  </div>
                  <p className="mt-1 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                    {formatMath(step.explanation)}
                  </p>
                  {renderControls()}
                </div>
              </div>
              <div className="min-w-0">
                <CodeBlock
                  code={lesson.javaCode}
                  label={`${lesson.title}.java`}
                  meta={`Time ${formatMath(lesson.timeComplexity)} · Space ${formatMath(lesson.spaceComplexity)}`}
                  highlightLines={step.codeLines ?? []}
                  allowFullscreen={false}
                />
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
