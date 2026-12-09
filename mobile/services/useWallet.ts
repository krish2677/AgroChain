import { useEffect, useState } from "react";
import { getWalletState, subscribeWallet, WalletState } from "./wallet";

/** Subscribes a component to the shared wallet connection state. */
export function useWallet(): WalletState {
  const [state, setState] = useState<WalletState>(getWalletState());

  useEffect(() => {
    setState(getWalletState());
    return subscribeWallet(setState);
  }, []);

  return state;
}
