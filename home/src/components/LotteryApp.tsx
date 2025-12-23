import { useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import { Contract, ethers } from 'ethers';
import { Header } from './Header';
import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { CONTRACT_ADDRESS, CONTRACT_ABI } from '../config/contracts';
import { publicClient } from '../config/viem';
import '../styles/LotteryApp.css';

const TICKET_PRICE = '0.001';
const DEFAULT_NUMBERS = Array.from({ length: 7 }, () => '');
const ZERO_HANDLE = '0x' + '0'.repeat(64);

function shortenHandle(handle: string) {
  if (!handle || handle === ZERO_HANDLE) {
    return '0x0';
  }
  return `${handle.slice(0, 6)}...${handle.slice(-4)}`;
}

function isValidDigit(value: string) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 1 && numeric <= 9;
}

export function LotteryApp() {
  const { address } = useAccount();
  const signerPromise = useEthersSigner();
  const { instance, isLoading: zamaLoading, error: zamaError } = useZamaInstance();

  const [numbers, setNumbers] = useState<string[]>(DEFAULT_NUMBERS);
  const [ticketHandles, setTicketHandles] = useState<string[]>([]);
  const [drawHandles, setDrawHandles] = useState<string[]>([]);
  const [encryptedPoints, setEncryptedPoints] = useState<string | null>(null);
  const [decryptedPoints, setDecryptedPoints] = useState<string | null>(null);
  const [hasActiveTicket, setHasActiveTicket] = useState(false);
  const [hasDrawResult, setHasDrawResult] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [isDecrypting, setIsDecrypting] = useState(false);

  const contractReady =
    CONTRACT_ADDRESS && CONTRACT_ADDRESS !== '0x0000000000000000000000000000000000000000';

  const refreshState = async (userAddress: `0x${string}`) => {
    if (!contractReady) {
      return;
    }

    try {
      const [ticketActive, drawActive, points, ticketNumbers, drawNumbers] = await Promise.all([
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'hasActiveTicket',
          args: [userAddress],
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'hasDrawResult',
          args: [userAddress],
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'getEncryptedPoints',
          args: [userAddress],
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'getTicketNumbers',
          args: [userAddress],
        }),
        publicClient.readContract({
          address: CONTRACT_ADDRESS,
          abi: CONTRACT_ABI,
          functionName: 'getDrawNumbers',
          args: [userAddress],
        }),
      ]);

      setHasActiveTicket(Boolean(ticketActive));
      setHasDrawResult(Boolean(drawActive));
      setEncryptedPoints(points as string);
      setTicketHandles(Array.from(ticketNumbers as readonly string[]));
      setDrawHandles(Array.from(drawNumbers as readonly string[]));
    } catch (error) {
      console.error('Failed to refresh state:', error);
      setStatusMessage('Unable to refresh lottery state. Please try again.');
    }
  };

  useEffect(() => {
    if (address && contractReady) {
      refreshState(address as `0x${string}`);
    }
  }, [address, contractReady]);

  const updateNumber = (index: number, value: string) => {
    const sanitized = value.replace(/[^0-9]/g, '').slice(-1);
    const updated = [...numbers];
    updated[index] = sanitized;
    setNumbers(updated);
  };

  const handlePurchase = async () => {
    if (!address) {
      setStatusMessage('Connect your wallet to purchase a ticket.');
      return;
    }
    if (!instance || zamaLoading || zamaError) {
      setStatusMessage('Encryption service is not ready yet.');
      return;
    }
    if (!contractReady) {
      setStatusMessage('Contract address is not configured.');
      return;
    }

    const parsedNumbers = numbers.map((value) => Number(value));
    if (parsedNumbers.some((value) => !Number.isInteger(value) || value < 1 || value > 9)) {
      setStatusMessage('Enter seven numbers between 1 and 9.');
      return;
    }

    setIsPurchasing(true);
    setStatusMessage('Encrypting your ticket and submitting the transaction...');
    setDecryptedPoints(null);

    try {
      const input = instance.createEncryptedInput(CONTRACT_ADDRESS, address);
      parsedNumbers.forEach((value) => input.add8(BigInt(value)));
      const encryptedInput = await input.encrypt();

      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer not available');
      }

      const lotteryContract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await lotteryContract.buyTicket(encryptedInput.handles, encryptedInput.inputProof, {
        value: ethers.parseEther(TICKET_PRICE),
      });

      await tx.wait();
      setStatusMessage('Ticket purchased. You can start the draw now.');
      await refreshState(address as `0x${string}`);
    } catch (error) {
      console.error('Ticket purchase failed:', error);
      setStatusMessage('Ticket purchase failed. Check your wallet and try again.');
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleStartDraw = async () => {
    if (!address) {
      setStatusMessage('Connect your wallet to start the draw.');
      return;
    }
    if (!contractReady) {
      setStatusMessage('Contract address is not configured.');
      return;
    }

    setIsDrawing(true);
    setStatusMessage('Starting the draw and calculating rewards...');
    setDecryptedPoints(null);

    try {
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer not available');
      }
      const lotteryContract = new Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
      const tx = await lotteryContract.startDraw();
      await tx.wait();

      setStatusMessage('Draw complete. Encrypted points have been updated.');
      await refreshState(address as `0x${string}`);
    } catch (error) {
      console.error('Draw failed:', error);
      setStatusMessage('Draw failed. Make sure you have an active ticket.');
    } finally {
      setIsDrawing(false);
    }
  };

  const handleDecryptPoints = async () => {
    if (!instance || !address) {
      setStatusMessage('Connect your wallet and initialize encryption first.');
      return;
    }
    if (!contractReady) {
      setStatusMessage('Contract address is not configured.');
      return;
    }
    if (!encryptedPoints || encryptedPoints === ZERO_HANDLE) {
      setDecryptedPoints('0');
      return;
    }

    setIsDecrypting(true);
    setStatusMessage('Requesting secure decryption...');

    try {
      const signer = await signerPromise;
      if (!signer) {
        throw new Error('Signer not available');
      }

      const keypair = instance.generateKeypair();
      const handles = [
        {
          handle: encryptedPoints,
          contractAddress: CONTRACT_ADDRESS,
        },
      ];
      const startTimeStamp = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddresses = [CONTRACT_ADDRESS];
      const eip712 = instance.createEIP712(keypair.publicKey, contractAddresses, startTimeStamp, durationDays);

      const signature = await signer.signTypedData(
        eip712.domain,
        {
          UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification,
        },
        eip712.message,
      );

      const result = await instance.userDecrypt(
        handles,
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractAddresses,
        address,
        startTimeStamp,
        durationDays,
      );

      const clearValue = result[encryptedPoints] ?? '0';
      setDecryptedPoints(String(clearValue));
      setStatusMessage('Points decrypted locally.');
    } catch (error) {
      console.error('Decryption failed:', error);
      setStatusMessage('Failed to decrypt points. Please try again.');
    } finally {
      setIsDecrypting(false);
    }
  };

  return (
    <div className="lottery-app">
      <Header />
      <main className="lottery-main">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">Encrypted seven-number draw</p>
            <h2>Lucky Veil Lottery</h2>
            <p className="hero-subtitle">
              Pick seven numbers, lock them with Zama FHE, and reveal your encrypted points when the draw completes.
            </p>
          </div>
          <div className="hero-card">
            <div>
              <span className="label">Ticket price</span>
              <p className="value">{TICKET_PRICE} ETH</p>
            </div>
            <div>
              <span className="label">Wallet</span>
              <p className="value">{address ? shortenHandle(address) : 'Not connected'}</p>
            </div>
            <div>
              <span className="label">Encryption</span>
              <p className="value">{zamaLoading ? 'Initializing' : zamaError ? 'Unavailable' : 'Ready'}</p>
            </div>
          </div>
        </section>

        <section className="grid">
          <div className="panel">
            <div className="panel-header">
              <h3>Buy Ticket</h3>
              <p>Enter seven digits from 1 to 9.</p>
            </div>
            <div className="numbers-grid">
              {numbers.map((value, index) => (
                <div key={`number-${index}`} className="number-cell">
                  <input
                    type="number"
                    min="1"
                    max="9"
                    value={value}
                    onChange={(event) => updateNumber(index, event.target.value)}
                    placeholder={`${index + 1}`}
                  />
                  <span className={`helper ${value && !isValidDigit(value) ? 'helper-error' : ''}`}>1-9</span>
                </div>
              ))}
            </div>
            <button
              className="primary-button"
              onClick={handlePurchase}
              disabled={
                isPurchasing || !contractReady || !address || numbers.some((value) => !isValidDigit(value))
              }
            >
              {isPurchasing ? 'Purchasing...' : 'Purchase Ticket'}
            </button>
            <div className="panel-footer">
              <span className={`status-pill ${hasActiveTicket ? 'status-active' : ''}`}>
                {hasActiveTicket ? 'Active ticket stored' : 'No active ticket'}
              </span>
              <span className="status-pill muted">{ticketHandles.length ? 'Encrypted ticket ready' : 'Encrypted ticket empty'}</span>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3>Start Draw</h3>
              <p>Generate seven encrypted random numbers and compute your reward.</p>
            </div>
            <button
              className="secondary-button"
              onClick={handleStartDraw}
              disabled={isDrawing || !hasActiveTicket || !contractReady}
            >
              {isDrawing ? 'Drawing...' : 'Start Draw'}
            </button>
            <div className="handle-list">
              <p className="label">Encrypted draw numbers</p>
              <div className="handle-grid">
                {drawHandles.length === 0 && <span className="handle-placeholder">No draw yet</span>}
                {drawHandles.map((handle, index) => (
                  <span key={`draw-${index}`} className="handle-chip">
                    {shortenHandle(handle)}
                  </span>
                ))}
              </div>
            </div>
            <div className="panel-footer">
              <span className={`status-pill ${hasDrawResult ? 'status-active' : ''}`}>
                {hasDrawResult ? 'Draw complete' : 'Draw pending'}
              </span>
            </div>
          </div>

          <div className="panel accent">
            <div className="panel-header">
              <h3>Your Points</h3>
              <p>Encrypted points stay private until you decrypt them locally.</p>
            </div>
            <div className="points-stack">
              <div>
                <span className="label">Encrypted handle</span>
                <p className="value monospace">{encryptedPoints ? shortenHandle(encryptedPoints) : '--'}</p>
              </div>
              <div>
                <span className="label">Decrypted points</span>
                <p className="value">{decryptedPoints ?? 'Hidden'}</p>
              </div>
            </div>
            <button
              className="ghost-button"
              onClick={handleDecryptPoints}
              disabled={isDecrypting || !encryptedPoints || !contractReady}
            >
              {isDecrypting ? 'Decrypting...' : 'Decrypt Points'}
            </button>
            <div className="handle-list">
              <p className="label">Encrypted ticket numbers</p>
              <div className="handle-grid">
                {ticketHandles.length === 0 && <span className="handle-placeholder">No ticket yet</span>}
                {ticketHandles.map((handle, index) => (
                  <span key={`ticket-${index}`} className="handle-chip">
                    {shortenHandle(handle)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="status-banner">
          <p>{statusMessage || 'Submit a ticket, start the draw, then decrypt your points.'}</p>
        </section>
      </main>
    </div>
  );
}
