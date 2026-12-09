// Outcome Resolver contract on GenLayer Studionet.
// Override with VITE_CONTRACT_ADDRESS to point the app at your own deployment.
// The default is the reference deployment from gosof32/genlayer-outcome-resolver,
// deployed 2026-12-09 via GenLayer Studio (deploy tx 0xc9fb733e5daa4570a4a34089edc61224b7a7386ab5e7cb038e052b08cb2b72b2).
export const DEFAULT_CONTRACT = "0x6aC14575Df32A0B10Dc1cd321f9792502A6904E8";
export const CONTRACT_ADDRESS = ((import.meta.env?.VITE_CONTRACT_ADDRESS ?? "").trim() || DEFAULT_CONTRACT);
export const NETWORK = "studionet";
export const CHAIN_ID = 61999;
export const CHAIN_ID_HEX = "0xF22F"; // 61999
export const RPC_URL = "https://studio.genlayer.com/api";
export const EXPLORER_BASE = "https://explorer-studio.genlayer.com";
export const CONTRACT_REPO = "https://github.com/gosof32/genlayer-outcome-resolver";
export const APP_REPO = "https://github.com/gosof32/outcome-resolver-dapp";

// Demo question created at deploy time (2026-12-09): "Does example.com contain
// the text 'Example Domain'?" — source https://example.com, evidence
// "Example Domain", deadline 1797418200. Resolved live the same day:
// RESOLVED, outcome YES, reason ok (resolve tx 0xe88ff946…).
export const DEMO_QUESTION_ID = 1;
