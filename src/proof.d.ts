/** One saved answer. It holds no name, address or IP. */
export interface Proof {
  /** The number that the visitor sees in the settings. */
  id: string;
  /** The number of the answer this one replaced. */
  previous?: string;
  /** When the server got it, ISO 8601, UTC. */
  at: string;
  /** The last day to keep it, by the term of the revision that the visitor read: 2029-12-23. */
  keepUntil: string;
  /** When the visitor answered, by the clock of the visitor. Earlier than `at` when the server could not be reached. */
  answered: string;
  revision: number;
  language: string;
  action: 'accept-all' | 'reject-all' | 'choose' | 'embed';
  gpc: boolean;
  granted: string[];
  refused: string[];
}
export type Save = (record: Proof) => unknown;
export interface ProofOptions {
  /** Puts the record in your database or file. A number may come twice, when the first reply was lost: keep the first. Delete records after `keepUntil`. */
  save: Save;
  /** Earlier registers, for pages that were opened before a change. */
  older?: object[];
  /** How many answers are taken in a minute, from all visitors together. Default 600. */
  perMinute?: number;
}
export function proofHandler(register: object, options: ProofOptions): (request: Request) => Promise<Response>;
