import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ProxyAgent, setGlobalDispatcher } from 'undici';

const ca = readFileSync(join(homedir(), '.WhistleAppData', '.whistle', 'certs', 'root.crt'));
setGlobalDispatcher(new ProxyAgent({
  uri: 'http://127.0.0.1:8899',
  requestTls: { ca },
}));
