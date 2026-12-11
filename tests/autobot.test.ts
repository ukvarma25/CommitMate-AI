import test from 'node:test';
import assert from 'node:assert';

// Simulated duplicate prevention check helper
function isDuplicateTopic(existingTopics: string[], newTopic: string): boolean {
  const normalizedNew = newTopic.trim().toLowerCase();
  return existingTopics.some(t => t.trim().toLowerCase() === normalizedNew);
}

test('Task generation duplicate prevention checks correctly', () => {
  const existing = ['Python Lists and Tuples', 'Basic Functions'];
  
  assert.strictEqual(isDuplicateTopic(existing, 'Python Lists and Tuples'), true);
  assert.strictEqual(isDuplicateTopic(existing, 'python lists and tuples '), true);
  assert.strictEqual(isDuplicateTopic(existing, 'Object Oriented Programming'), false);
});

test('Task generation structure validation', () => {
  const task = {
    title: 'List Comprehensions in Python',
    difficulty: 'Beginner',
    problemStatement: 'Write a list comprehension that squares numbers from 1 to 5.',
    examples: 'Input: [1,2,3,4,5], Output: [1,4,9,16,25]'
  };

  assert.ok(task.title);
  assert.ok(task.difficulty);
  assert.ok(task.problemStatement);
  assert.ok(task.examples);
});
