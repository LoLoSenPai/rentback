import type { RentBackApiAccount, RentBackApiResult } from "@/lib/solana/scan";
import {
  additionalUnlock,
  calculateProjectedClaimableLamports,
  formatLamportsAsSol,
  projectRentMinimumFromLamportsPerByte,
} from "@/lib/rent-calculations";
import { getRentRollout } from "@/lib/rent-phases";

type ScanAccountDisplayRow = {
  accountAddress: string;
  program: string;
  mint: string;
  dataSizeText: string;
  claimableNow: string;
  projectedPhase2: string;
  isNativeWrapped: boolean;
  isClaimEligible: boolean;
};

export type ScanDisplayViewModel = {
  rollout: ReturnType<typeof getRentRollout>;
  totals: {
    claimableNowSol: string;
    projectedNextPhaseTotalSol: string;
    additionalUnlockNextPhaseSol: string;
    projectedPhase2TotalSol: string;
    projectedPhase5TotalSol: string;
    additionalUnlockPhase2Sol: string;
    additionalUnlockPhase5Sol: string;
    claimableAccounts: number;
  };
  accountRows: ScanAccountDisplayRow[];
  claimableProgramCounts: Record<string, number>;
};

export function buildScanViewModel(scanResult: RentBackApiResult): ScanDisplayViewModel {
  const rollout = getRentRollout(scanResult.rentLamportsPerByte);
  const nextPhase = rollout.next;
  const claimableNowLamports = BigInt(scanResult.totals.claimableNowLamports);
  // Keep historical phase-2 API fields unchanged; calculate the next phase
  // from the scanned balances, including accounts already reclaimed today.
  const additionalUnlockNextPhaseLamports = nextPhase ? scanResult.accounts.reduce((total, account) => {
    if (account.isNativeWrapped) return total;
    const projected = calculateProjectedClaimableLamports(
      BigInt(account.lamports),
      projectRentMinimumFromLamportsPerByte(account.dataSize, nextPhase.lamportsPerByte),
    );
    return total + additionalUnlock(BigInt(account.claimableNowLamports), projected);
  }, 0n) : 0n;
  const projectedPhase2TotalSol = formatLamportsAsSol(
    claimableNowLamports + BigInt(scanResult.totals.additionalUnlockPhase2Lamports),
  );
  const projectedPhase5TotalSol = formatLamportsAsSol(
    claimableNowLamports + BigInt(scanResult.totals.additionalUnlockPhase5Lamports),
  );

  const claimableProgramCounts: Record<string, number> = {};
  const accountRows = scanResult.accounts.map((account: RentBackApiAccount) => {
    if (account.isClaimEligible) {
      claimableProgramCounts[account.program] = (claimableProgramCounts[account.program] ?? 0) + 1;
    }

    return {
      accountAddress: account.accountAddress,
      program: account.program,
      mint: account.mint,
      dataSizeText: `${account.dataSize} bytes`,
      claimableNow: `${account.claimableNowSol} SOL`,
      projectedPhase2: `${account.projectedPhase2ClaimableSol} SOL`,
      isNativeWrapped: account.isNativeWrapped,
      isClaimEligible: account.isClaimEligible,
    };
  });

  return {
    rollout,
    totals: {
      claimableNowSol: `${scanResult.totals.claimableNowSol} SOL`,
      projectedNextPhaseTotalSol: `${formatLamportsAsSol(claimableNowLamports + additionalUnlockNextPhaseLamports)} SOL`,
      additionalUnlockNextPhaseSol: `${formatLamportsAsSol(additionalUnlockNextPhaseLamports)} SOL`,
      projectedPhase2TotalSol: `${projectedPhase2TotalSol} SOL`,
      projectedPhase5TotalSol: `${projectedPhase5TotalSol} SOL`,
      additionalUnlockPhase2Sol: `${scanResult.totals.additionalUnlockPhase2Sol} SOL`,
      additionalUnlockPhase5Sol: `${scanResult.totals.additionalUnlockPhase5Sol} SOL`,
      claimableAccounts: scanResult.totals.claimableAccounts,
    },
    accountRows,
    claimableProgramCounts,
  };
}
