export interface CryptoWalletEntry {
  label: string;
  networks: string;
  address: string;
}

export const PROJECT_META = {
  name: 'Lean Reviewer',
  version: '1.0.0',
  author: 'Moran Koren',
  copyright: 'Copyright © 2026 Moran Koren',
  license: 'Apache-2.0',
  repoUrl: 'https://github.com/morankor/lean-reviewer',
  licenseUrl: 'https://github.com/morankor/lean-reviewer/blob/main/LICENSE',
  // Add your public receiving address(es) or ENS name here when ready:
  cryptoWallets: [] as CryptoWalletEntry[],
};
