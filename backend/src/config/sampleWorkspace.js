import * as Y from 'yjs';

export const SAMPLE_WORKSPACE_NAME = 'Sample Multi-Language Workspace';

export const SAMPLE_WORKSPACE_FILES = [
  {
    id: 'sample_js_algo',
    name: 'javascript/algorithms.js',
    content: `// Binary Search & Fibonacci (Node.js)
function fibonacci(n) {
  const seq = [0, 1];
  for (let i = 2; i < n; i++) {
    seq.push(seq[i - 1] + seq[i - 2]);
  }
  return seq.slice(0, n);
}

function binarySearch(arr, target) {
  let left = 0;
  let right = arr.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) left = mid + 1;
    else right = mid - 1;
  }
  return -1;
}

const fib = fibonacci(10);
console.log('Fibonacci(10):', fib.join(', '));

const target = 21;
const index = binarySearch(fib, target);
console.log(\`Index of \${target} in sequence:\`, index);
`,
  },
  {
    id: 'sample_js_stats',
    name: 'javascript/data_processor.js',
    content: `// Sales Data Aggregator (Node.js)
const orders = [
  { region: 'North', amount: 120 },
  { region: 'South', amount: 85 },
  { region: 'North', amount: 240 },
  { region: 'East', amount: 190 },
  { region: 'South', amount: 155 },
  { region: 'West', amount: 310 },
];

const totalsByRegion = orders.reduce((acc, order) => {
  acc[order.region] = (acc[order.region] || 0) + order.amount;
  return acc;
}, {});

const grandTotal = orders.reduce((sum, o) => sum + o.amount, 0);
const topRegion = Object.entries(totalsByRegion).sort((a, b) => b[1] - a[1])[0];

console.log('Totals by region:', totalsByRegion);
console.log(\`Grand total: $\${grandTotal}\`);
console.log(\`Top region: \${topRegion[0]} ($\${topRegion[1]})\`);
`,
  },
  {
    id: 'sample_py_stats',
    name: 'python/stats_and_primes.py',
    content: `# Summary Statistics & Prime Sieve (Python 3)
import statistics

def sieve_primes(limit):
    is_prime = [True] * (limit + 1)
    is_prime[0] = is_prime[1] = False
    for p in range(2, int(limit ** 0.5) + 1):
        if is_prime[p]:
            for mult in range(p * p, limit + 1, p):
                is_prime[mult] = False
    return [n for n, flag in enumerate(is_prime) if flag]

scores = [72, 85, 90, 94, 68, 88, 91, 79, 83, 96]
print("Scores:", scores)
print(f"Mean:   {statistics.mean(scores):.2f}")
print(f"Median: {statistics.median(scores):.2f}")
print(f"StdDev: {statistics.stdev(scores):.2f}")

primes = sieve_primes(50)
print(f"Primes <= 50 ({len(primes)}): {primes}")
`,
  },
  {
    id: 'sample_py_tasks',
    name: 'python/task_scheduler.py',
    content: `# Priority Task Runner Simulation (Python 3)
import heapq

tasks = [
    (2, "Write unit tests"),
    (1, "Fix auth token check"),
    (3, "Update README docs"),
    (1, "Deploy hotfix"),
    (2, "Refactor API logger"),
]

heapq.heapify(tasks)
print("Executing tasks by priority:")
step = 1
while tasks:
    priority, title = heapq.heappop(tasks)
    print(f"  {step}. [P{priority}] {title}")
    step += 1
`,
  },
  {
    id: 'sample_cpp_main',
    name: 'cpp/main.cpp',
    content: `// Vector Sorting & Prefix Sums (C++)
#include <algorithm>
#include <iostream>
#include <numeric>
#include <vector>

int main() {
    std::vector<int> values = {42, 7, 19, 88, 3, 25, 14};
    std::sort(values.begin(), values.end());

    std::cout << "Sorted values: ";
    for (int v : values) {
        std::cout << v << " ";
    }
    std::cout << "\\n";

    int sum = std::accumulate(values.begin(), values.end(), 0);
    double avg = static_cast<double>(sum) / values.size();
    std::cout << "Sum: " << sum << ", Avg: " << avg << "\\n";
    return 0;
}
`,
  },
  {
    id: 'sample_java_main',
    name: 'java/Main.java',
    content: `// Word Frequency Counter (Java)
import java.util.LinkedHashMap;
import java.util.Map;

public class Main {
    public static void main(String[] args) {
        String text = "code hive builds fast code together with code hive";
        String[] words = text.split(" ");
        Map<String, Integer> freq = new LinkedHashMap<>();

        for (String w : words) {
            freq.put(w, freq.getOrDefault(w, 0) + 1);
        }

        System.out.println("Word frequencies:");
        for (Map.Entry<String, Integer> entry : freq.entrySet()) {
            System.out.println("  " + entry.getKey() + ": " + entry.getValue());
        }
    }
}
`,
  },
  {
    id: 'sample_go_main',
    name: 'go/main.go',
    content: `// Slice Statistics (Go)
package main

import "fmt"

func main() {
	nums := []int{12, 45, 7, 23, 89, 34}
	minVal, maxVal, sum := nums[0], nums[0], 0

	for _, n := range nums {
		if n < minVal {
			minVal = n
		}
		if n > maxVal {
			maxVal = n
		}
		sum += n
	}

	avg := float64(sum) / float64(len(nums))
	fmt.Printf("Numbers: %v\\n", nums)
	fmt.Printf("Min: %d | Max: %d | Sum: %d | Avg: %.2f\\n", minVal, maxVal, sum, avg)
}
`,
  },
  {
    id: 'sample_rust_main',
    name: 'rust/main.rs',
    content: `// Iterator Pipeline (Rust)
fn main() {
    let numbers = vec![1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    let even_squares: Vec<i32> = numbers
        .iter()
        .filter(|&&n| n % 2 == 0)
        .map(|&n| n * n)
        .collect();

    let total: i32 = even_squares.iter().sum();
    println!("Even squares: {:?}", even_squares);
    println!("Sum of even squares: {}", total);
}
`,
  },
  {
    id: 'sample_readme',
    name: 'README.md',
    content: `# Sample Multi-Language Workspace

Select any file below and click **Run** to execute it:

- \`javascript/algorithms.js\` — Fibonacci sequence & binary search
- \`javascript/data_processor.js\` — Sales aggregation by region
- \`python/stats_and_primes.py\` — Summary statistics & Sieve of Eratosthenes
- \`python/task_scheduler.py\` — Priority queue task runner
- \`cpp/main.cpp\` — Sorting & average with STL
- \`java/Main.java\` — Word frequency counter (class \`Main\`)
- \`go/main.go\` — Slice min/max/sum/avg
- \`rust/main.rs\` — Iterator filter/map/sum

Feel free to edit, add folders, rename, or delete this workspace anytime.
`,
  },
];

export const buildSampleWorkspaceSnapshot = () => {
  const doc = new Y.Doc();
  const filesMap = doc.getMap('files');
  const now = Date.now();

  SAMPLE_WORKSPACE_FILES.forEach((file) => {
    const fileMap = new Y.Map();
    fileMap.set('id', file.id);
    fileMap.set('name', file.name);
    const ytext = new Y.Text();
    ytext.insert(0, file.content);
    fileMap.set('text', ytext);
    fileMap.set('createdAt', now);
    fileMap.set('updatedAt', now);
    filesMap.set(file.id, fileMap);
  });

  // Preserve legacy root Y.Text('code') mirroring the first executable file
  const legacyCode = doc.getText('code');
  legacyCode.insert(0, SAMPLE_WORKSPACE_FILES[0].content);

  const meta = doc.getMap('meta');
  meta.set('language_id', 63);
  meta.set('language', 'javascript');
  meta.set('stdin', '');
  meta.set('activeFileId', SAMPLE_WORKSPACE_FILES[0].id);

  const update = Y.encodeStateAsUpdate(doc);
  const base64 = Buffer.from(update).toString('base64');
  doc.destroy();
  return base64;
};
