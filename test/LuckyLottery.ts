import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { LuckyLottery, LuckyLottery__factory } from "../types";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("LuckyLottery")) as LuckyLottery__factory;
  const lotteryContract = (await factory.deploy()) as LuckyLottery;
  const lotteryContractAddress = await lotteryContract.getAddress();

  return { lotteryContract, lotteryContractAddress };
}

async function decryptNumbers(
  numbers: readonly string[],
  contractAddress: string,
  signer: HardhatEthersSigner,
): Promise<number[]> {
  const decrypted = await Promise.all(
    numbers.map((handle) =>
      fhevm.userDecryptEuint(FhevmType.euint8, handle, contractAddress, signer).then((value) => Number(value)),
    ),
  );
  return decrypted;
}

describe("LuckyLottery", function () {
  let signers: Signers;
  let lotteryContract: LuckyLottery;
  let lotteryContractAddress: string;

  before(async function () {
    const ethSigners: HardhatEthersSigner[] = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }

    ({ lotteryContract, lotteryContractAddress } = await deployFixture());
  });

  it("rejects purchases with incorrect price", async function () {
    await fhevm.initializeCLIApi();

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

    await expect(
      lotteryContract
        .connect(signers.alice)
        .buyTicket(encryptedInput.handles, encryptedInput.inputProof, { value: ethers.parseEther("0.0005") }),
    ).to.be.revertedWith("Invalid ticket price");
  });

  it("runs a draw, decrypts numbers, and awards expected points", async function () {
    await fhevm.initializeCLIApi();

    const ticketNumbers = [1, 2, 3, 4, 5, 6, 7];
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

    await lotteryContract
      .connect(signers.alice)
      .buyTicket(encryptedInput.handles, encryptedInput.inputProof, { value: ethers.parseEther("0.001") });

    expect(await lotteryContract.hasActiveTicket(signers.alice.address)).to.eq(true);

    const encryptedTicket = await lotteryContract.getTicketNumbers(signers.alice.address);
    const decryptedTicket = await decryptNumbers(encryptedTicket, lotteryContractAddress, signers.alice);

    expect(decryptedTicket).to.deep.eq(ticketNumbers);

    await lotteryContract.connect(signers.alice).startDraw();

    expect(await lotteryContract.hasActiveTicket(signers.alice.address)).to.eq(false);
    expect(await lotteryContract.hasDrawResult(signers.alice.address)).to.eq(true);

    const encryptedDraw = await lotteryContract.getDrawNumbers(signers.alice.address);
    const decryptedDraw = await decryptNumbers(encryptedDraw, lotteryContractAddress, signers.alice);

    for (const value of decryptedDraw) {
      expect(value).to.be.gte(1);
      expect(value).to.be.lte(9);
    }

    const matches = decryptedDraw.reduce((acc, value, index) => acc + (value === ticketNumbers[index] ? 1 : 0), 0);
    const expectedReward = matches >= 3 ? 10000 : matches === 2 ? 1000 : matches === 1 ? 100 : 0;

    const encryptedPoints = await lotteryContract.getEncryptedPoints(signers.alice.address);
    const clearPoints = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedPoints,
      lotteryContractAddress,
      signers.alice,
    );

    expect(Number(clearPoints)).to.eq(expectedReward);
  });

  it("requires a ticket before starting the draw", async function () {
    await expect(lotteryContract.connect(signers.alice).startDraw()).to.be.revertedWith("Ticket not active");
  });
});
