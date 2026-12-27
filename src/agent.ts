import { createAgent } from '@ui-sdk/react/agent';

const agent = createAgent();

Object.assign(window, { agent });

export { agent };
