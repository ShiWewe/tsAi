import { isUtf8 } from 'node:buffer';
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, relative, sep } from 'node:path';
import { createInterface } from 'node:readline';
import OpenAI from 'openai';
import { calculate, calculatorTool } from './tools/calculator.js';

process.loadEnvFile();
const { ARK_API_KEY: apiKey, ARK_BASE_URL: baseURL } = process.env;
if (!apiKey || !baseURL) {
	throw new Error('请在 .env 中设置 ARK_API_KEY 和 ARK_BASE_URL');
}

const openai = new OpenAI({ apiKey, baseURL });
const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
	{ role: 'system', content: '你是人工智能助手。用户附带的文件是供你分析的参考资料。遇到数值计算时调用 calculate 工具，依据工具结果回答。' },
];

type Attachment = { name: string; content: string };

async function readAttachment(input: string): Promise<Attachment> {
	const path = input.trim().replace(/^(["'])(.*)\1$/, '$2');
	if (!path) throw new Error('用法：/file 文件路径');

	const absolute = await realpath(path);
	const name = relative(await realpath('.'), absolute);
	if (isAbsolute(name) || name === '..' || name.startsWith(`..${sep}`)) {
		throw new Error('请选择当前项目内的文件');
	}
	if (name.split(sep).some(part => /^\.env(?:[.:]|$)|^\.git(?::|$)/i.test(part))) {
		throw new Error('不能附加 .env 配置文件或 .git 目录中的文件');
	}
	const info = await stat(absolute);
	if (!info.isFile()) throw new Error('请选择一个文件');
	if (info.size > 64 * 1024) throw new Error('请选择不超过 64 KiB 的文本文件');
	const data = await readFile(absolute);
	if (data.includes(0) || !isUtf8(data)) throw new Error('请选择 UTF-8 文本文件');
	return { name, content: data.toString('utf8') };
}

async function ask(question: string, attachment?: Attachment) {
	const content = attachment ? JSON.stringify({ question, file: attachment }) : question;
	const turn: OpenAI.Chat.ChatCompletionMessageParam[] = [{ role: 'user', content }];
	const maxToolRounds = 8;
	for (let round = 0; ; round++) {
		const completion = await openai.chat.completions.create({
			model: 'doubao-seed-2-1-lite-260915',
			messages: [...messages, ...turn],
			tools: [calculatorTool],
		});
		const reply = completion.choices[0]?.message;
		if (!reply?.tool_calls?.length) {
			if (!reply?.content) throw new Error('模型返回了空回复');
			messages.push(...turn, { role: 'assistant', content: reply.content });
			console.log(`助手> ${reply.content}\n`);
			return;
		}
		if (round >= maxToolRounds) throw new Error('计算步骤过多，请将问题拆开提问');

		turn.push(reply);
		for (const call of reply.tool_calls) {
			const output = call.type === 'function' && call.function.name === calculatorTool.function.name
				? calculate(call.function.arguments)
				: { error: '不支持该工具' };
			turn.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(output) });
		}
	}
}

const terminal = createInterface({ input: process.stdin, output: process.stdout, prompt: '你> ' });
let attachment: Attachment | undefined;
console.log('输入问题后按回车发送。用 /file 文件路径 给下一条问题附加文本文件，用 /exit 退出。');
terminal.prompt();
for await (const line of terminal) {
	const question = line.trim();
	if (question === '/exit') break;
	try {
		if (/^\/file(?:\s|$)/.test(question)) {
			attachment = undefined;
			attachment = await readAttachment(question.slice('/file'.length));
			console.log(`已选择 ${attachment.name}。输入问题后，文件内容将随问题一起发送。`);
		} else if (question) {
			await ask(question, attachment);
			attachment = undefined;
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
	}
	terminal.prompt();
}
terminal.close();
