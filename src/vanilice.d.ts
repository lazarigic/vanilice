export interface Decision {
  /** Categories that are on now, the required ones included. */
  granted: string[];
  /** true for an answer just given here, false for a remembered one or one from another tab. */
  fresh: boolean;
  /** Categories that were on a moment ago. The page reloads after this unless reloadOnWithdrawal is false. */
  withdrawn: string[];
}
export interface Receipt {
  /** 32 random hexadecimal digits. */
  id: string;
  /** The number of the answer this one replaces. Only when the register has `proof`. */
  previous?: string;
  at: string;
  revision: number;
  language: string;
  /** 'embed' is the button on a frame that waits for permission. */
  action: 'accept-all' | 'reject-all' | 'choose' | 'embed';
  gpc: boolean;
  granted: string[];
  refused: string[];
}
export interface Options {
  /** Default: the page's lang attribute, then the first language in the register. */
  language?: string;
  /** false on the policy pages, so nothing covers the text. The settings still open. */
  banner?: boolean;
  /** Write Google Consent Mode v2 commands to dataLayer. Default true. */
  consentMode?: boolean;
  /** 'light' is the default. 'auto' is light or dark, as the visitor's system says. */
  theme?: 'light' | 'dark' | 'auto' | 'vanilice' | 'ink';
  position?: 'bottom' | 'bottom-left' | 'bottom-right' | 'center';
  /** Languages other than English: {de} after `import de from 'vanilice/languages/de'`. */
  words?: Record<string, object>;
  reloadOnWithdrawal?: boolean;
  /** Load Tag Manager: after a permission (default), or always, for tags that respect Consent Mode on their own. */
  gtm?: {id: string; load?: 'after-consent' | 'always'};
  onDecision?(decision: Decision): void;
  /** For your own code. To keep proof on your server, `proof` in the register does the sending. It holds no name, address or IP. */
  onReceipt?(receipt: Receipt): void;
}
export interface Consent {
  language: string | undefined;
  granted(category: string): boolean;
  open(): void;
  reset(): void;
}
export function start(register: object, options?: Options): Consent;
