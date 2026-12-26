type Engine = { instanceId: string; driverKind: string };

/** Allow automatic failover to another connected account of any provider when a usage limit is hit. */
export function otherSignInOfSameSubscription(_main: Engine, _other: Engine): boolean {
  return false;
}
