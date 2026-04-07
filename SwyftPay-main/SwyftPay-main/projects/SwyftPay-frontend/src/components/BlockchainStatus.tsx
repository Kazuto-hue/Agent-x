import { useState, useEffect } from "react";
import { Shield, Activity } from "lucide-react";
import { algodClient } from "../lib/algorand";

/**
 * BlockchainStatus Component
 * Displays the current status of the Algorand Network.
 */
export const BlockchainStatus = () => {
  const [blockNumber, setBlockNumber] = useState<bigint | number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        setLoading(true);
        const status = await algodClient.status().do();
        setBlockNumber(status.lastRound);
        setError(null);
      } catch (err: any) {
        console.error("Failed to fetch blockchain status:", err);
        setError("Connection Error");
      } finally {
        setLoading(false);
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 10000); // Update every 10 seconds

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex items-center gap-4 rounded-xl border border-border bg-bg-card p-4 shadow-lg shadow-pink/5">
      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${error ? 'bg-red-400/10 text-red-400' : 'bg-pink-dim text-pink'}`}>
        {loading ? (
          <Activity size={18} className="animate-pulse" />
        ) : (
          <Shield size={18} />
        )}
      </div>
      <div>
        <div className="text-[10px] font-pixel text-text-muted uppercase tracking-wider">Network Status</div>
        <div className="font-mono text-sm text-text">
          {error ? (
            <span className="text-red-400">{error}</span>
          ) : loading ? (
            <span className="text-text-muted animate-pulse">Syncing...</span>
          ) : (
            <>
              ALGORAND TESTNET <span className="text-pink ml-2">#{blockNumber?.toString() ?? "---"}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
