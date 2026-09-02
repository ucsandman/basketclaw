// Coinbase tokenized stocks on Base (B20). Source: docs.base.org/base-chain/asset-issuance/tokenized-stocks-on-base
export interface Stock { ticker: string; name: string; address: `0x${string}`; feed: `0x${string}` }

export const STOCKS: Stock[] = [
  { ticker: 'AAPLc', name: 'Apple', address: '0xb200000000000000000000C2e324d24d7eEcd1fb', feed: '0x787f13dEa48Db0897CbCDD985de77809D837F988' },
  { ticker: 'AMZNc', name: 'Amazon', address: '0xb200000000000000000000d9192b6B456483C2E8', feed: '0x06A8E4b3aBB3B7543d8396FB2B763d22820cB295' },
  { ticker: 'COINc', name: 'Coinbase', address: '0xb200000000000000000000c85a31389D71F3ecfb', feed: '0x408e44f504A7371a345F03a73dDC96A4b48e8aa7' },
  { ticker: 'CRCLc', name: 'Circle', address: '0xB20000000000000000000019f6E7C675b73C2e4D', feed: '0x0231cF2635D1E17bB5c2462cc7504Ba1fBd61f33' },
  { ticker: 'GOOGLc', name: 'Alphabet', address: '0xb2000000000000000000002D0BA3164cc74f58B7', feed: '0x5bF49E0ffA937CE2FfF033c739aD7C634c4D34F2' },
  { ticker: 'INTCc', name: 'Intel', address: '0xB2000000000000000000004AFF16039bA04bdFBc', feed: '0xAB657C39bac0D5886250D70849e2E3E008F2EECB' },
  { ticker: 'METAc', name: 'Meta', address: '0xb2000000000000000000008bC8786B856E61707C', feed: '0x6526aE6797A76123638b863AeE4dD27Ba4E4b27D' },
  { ticker: 'MSFTc', name: 'Microsoft', address: '0xB200000000000000000000Ab99cFa739E253872B', feed: '0xeB10A6c9aa7E537aEd766C08c35Dae35B321b18c' },
  { ticker: 'MSTRc', name: 'Strategy', address: '0xb2000000000000000000004884b426556b92883d', feed: '0xB3cE282CD188b35DA0E38D8Bc7d58e33173D202a' },
  { ticker: 'NVDAc', name: 'NVIDIA', address: '0xb20000000000000000000078ee7ce2fE4908108C', feed: '0x04689a41629776563E6822F76f2e57D148d28513' },
  { ticker: 'SNDKc', name: 'Sandisk', address: '0xb200000000000000000000397293Cb8cda9a10c5', feed: '0x388b0dC46C0Fb05A74BeE0994fa5b02c6Fcca2eA' },
  { ticker: 'SPCXc', name: 'SpaceX', address: '0xb2000000000000000000007b9fcbd005511aCBd5', feed: '0x6A634B235903C4ad6376892180d6fF8612e3Fa68' },
  { ticker: 'TSLAc', name: 'Tesla', address: '0xb2000000000000000000001e800a7f5189430cD0', feed: '0xFaf869185383a24F8cb00e27BdA6b63B9905DCb4' },
];

export const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const;
// Aerodrome Slipstream, newest CLFactory (deployed 2026-04-07; the deep tokenized-stock/USDC pools live here at tick spacing 10).
export const CL_FACTORY = '0xf8f2eB4940CFE7d13603DDDD87f123820Fc061Ef' as const;
export const CL_QUOTER = '0x514c8B5f54112481E28028F1166Bd78501089259' as const; // QuoterV2 for that factory
export const CL_ROUTER = '0x698Cb2b6dd822994581fEa6eA4Fc755d1363A92F' as const; // SwapRouter for that factory
export const CL_TICK_SPACINGS = [10, 1, 50, 100, 200, 2000];
export const TOKEN_DECIMALS = 8;
