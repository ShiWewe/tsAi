import type OpenAI from 'openai';

const operations: Record<string, (...operands: number[]) => number> = {
	add: (a, b) => a + b,
	subtract: (a, b) => a - b,
	multiply: (a, b) => a * b,
	divide: (a, b) => a / b,
	sqrt: Math.sqrt,
	cbrt: Math.cbrt,
	square: a => a ** 2,
	cube: a => a ** 3,
};

export const calculatorTool: OpenAI.Chat.ChatCompletionFunctionTool = {
	type: 'function',
	function: {
		name: 'calculate',
		description: '计算一步实数运算。复合算式可以依次调用，将上一步的结果作为下一步的操作数。',
		parameters: {
			type: 'object',
			properties: {
				operation: { type: 'string', enum: Object.keys(operations) },
				operands: {
					type: 'array',
					items: { type: 'number' },
					minItems: 1,
					maxItems: 2,
					description: '加减乘除按算式从左到右传两个数。平方根、立方根、平方、立方传一个数。',
				},
			},
			required: ['operation', 'operands'],
			additionalProperties: false,
		},
	},
};

export function calculate(rawArguments: string): { result: number } | { error: string } {
	let input;
	try {
		input = JSON.parse(rawArguments);
	} catch {
		return { error: '计算参数必须是有效的 JSON' };
	}
	const { operation, operands } = input ?? {};
	if (typeof operation !== 'string' || !Object.hasOwn(operations, operation)) {
		return { error: '不支持该运算' };
	}
	const evaluate = operations[operation];
	if (!Array.isArray(operands) || operands.length !== evaluate.length || !operands.every(Number.isFinite)) {
		return { error: `${operation} 需要 ${evaluate.length} 个有限数值` };
	}
	if (operation === 'divide' && operands[1] === 0) return { error: '除数不能为零' };
	if (operation === 'sqrt' && operands[0] < 0) return { error: '负数没有实数平方根' };

	const result = evaluate(...operands);
	return Number.isFinite(result) ? { result } : { error: '计算结果超出数值范围' };
}
