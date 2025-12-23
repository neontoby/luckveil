import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm, deployments } from "hardhat";
import { LuckyLottery } from "../types";
import { expect } from "chai";

type Signers = {
  alice: HardhatEthersSigner;
};

describe("LuckyLotterySepolia", function () {
  let signers: Signers;
  let lotteryContract: LuckyLottery;
  let lotteryContractAddress: string;
  let step: number;
  let steps: number;

  function progress(message: string) {
    console.log(`${++step}/${steps} ${message}`);
  }

  before(async function () {
    if (fhevm.isMock) {
      console.warn(`This hardhat test suite can only run on Sepolia Testnet`);
      this.skip();
    }

    try {
      const deployment = await deployments.get("LuckyLottery");
      lotteryContractAddress = deployment.address;
      lotteryContract = await ethers.getContractAt("LuckyLottery", deployment.address);
    } catch (e) {
      (e as Error).message += ". Call 'npx hardhat deploy --network sepolia'";
      throw e;
    }

    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { alice: ethSigners[0] };
  });

  beforeEach(async () => {
    step = 0;
    steps = 0;
  });

  it("purchases a ticket and starts a draw", async function () {
    steps = 6;
    this.timeout(4 * 60000);

    await fhevm.initializeCLIApi();

    progress("Encrypting ticket numbers...");
    const encryptedInput = await fhevm
      .createEncryptedInput(lotteryContractAddress, signers.alice.address)
      .add8(1n)
      .add8(2n)
      .add8(3n)
      .add8(4n)
      .add8(5n)
      .add8(6n)
      .add8(7n)
      .encrypt();

    progress("Submitting ticket purchase...");
    let tx = await lotteryContract
      .connect(signers.alice)
      .buyTicket(encryptedInput.handles, encryptedInput.inputProof, { value: ethers.parseEther("0.001") });
    await tx.wait();

    progress("Starting draw...");
    tx = await lotteryContract.connect(signers.alice).startDraw();
    await tx.wait();

    progress("Reading encrypted points...");
    const encryptedPoints = await lotteryContract.getEncryptedPoints(signers.alice.address);
    expect(encryptedPoints).to.not.eq(ethers.ZeroHash);

    progress("Reading draw status...");
    const hasDraw = await lotteryContract.hasDrawResult(signers.alice.address);
    expect(hasDraw).to.eq(true);
  });
});
