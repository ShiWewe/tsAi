import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculate } from '../src/tools/calculator.js';

test('计算四则运算、平方、立方和实数方根', () => {
	const cases = [
		['add', [-2, 2], 0],
		['subtract', [3, 8], -5],
		['multiply', [0.5, 6], 3],
		['divide', [7, 2], 3.5],
		['sqrt', [81], 9],
		['cbrt', [-27], -3],
		['square', [-4], 16],
		['cube', [-4], -64],
	] as const;
	for (const [operation, operands, result] of cases) {
		assert.deepEqual(calculate(JSON.stringify({ operation, operands })), { result });
	}
});

test('无效输入和没有有限实数结果的运算会返回错误', () => {
	for (const input of [
		'{', 'null',
		'{"operation":"toString","operands":[1]}',
		'{"operation":"divide","operands":[1,0]}',
		'{"operation":"sqrt","operands":[-1]}',
		'{"operation":"add","operands":[1]}',
		'{"operation":"square","operands":[2,3]}',
		'{"operation":"cube","operands":["3"]}',
		'{"operation":"multiply","operands":[1e308,2]}',
	]) {
		assert.ok('error' in calculate(input), input);
	}
});
