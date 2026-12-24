import type {IncomingMessage, ServerResponse} from 'node:http';
import type {Proof, Save} from './proof.js';
export function saveTo(folder: string): Save;
export function forgetOld(folder: string): Promise<string[]>;
export function findProof(folder: string, id: string): Promise<Proof[]>;
export function nodeListener(handler: (request: Request) => Promise<Response>): (request: IncomingMessage, response: ServerResponse) => Promise<void>;
