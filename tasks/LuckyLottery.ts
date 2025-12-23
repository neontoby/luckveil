import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

/**
 * Example:
 *   - npx hardhat --network localhost task:address
 *   - npx hardhat --network sepolia task:address
 */
task("task:address", "Prints the LuckyLottery address").setAction(async function (_taskArguments: TaskArguments, hre) {
  const { deployments } = hre;

  const deployment = await deployments.get("LuckyLottery");

  console.log("LuckyLottery address is " + deployment.address);
});

/**
 * Example:
 *   - npx hardhat --network localhost task:buy-ticket --numbers 1,2,3,4,5,6,7
 *   - npx hardhat --network sepolia task:buy-ticket --numbers 1,2,3,4,5,6,7
 */
task("task:buy-ticket", "Buys a lottery ticket with 7 encrypted numbers")
  .addOptionalParam("address", "Optionally specify the LuckyLottery contract address")
  .addParam("numbers", "Comma-separated list of 7 numbers (1-9)")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    const rawNumbers = String(taskArguments.numbers)
      .split(",")
      .map((value) => parseInt(value.trim(), 10))
      .filter((value) => Number.isInteger(value));

    if (rawNumbers.length !== 7) {
      throw new Error(`--numbers must contain exactly 7 integers`);
    }

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("LuckyLottery");
    console.log(`LuckyLottery: ${deployment.address}`);

    const signers = await ethers.getSigners();
    const lotteryContract = await ethers.getContractAt("LuckyLottery", deployment.address);

    const encryptedInput = await fhevm
      .createEncryptedInput(deployment.address, signers[0].address)
      .add8(BigInt(rawNumbers[0]))
      .add8(BigInt(rawNumbers[1]))
      .add8(BigInt(rawNumbers[2]))
      .add8(BigInt(rawNumbers[3]))
      .add8(BigInt(rawNumbers[4]))
      .add8(BigInt(rawNumbers[5]))
      .add8(BigInt(rawNumbers[6]))
      .encrypt();

    const tx = await lotteryContract
      .connect(signers[0])
      .buyTicket(encryptedInput.handles, encryptedInput.inputProof, { value: ethers.parseEther("0.001") });
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:start-draw
 *   - npx hardhat --network sepolia task:start-draw
 */
task("task:start-draw", "Starts the draw for the connected account")
  .addOptionalParam("address", "Optionally specify the LuckyLottery contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;

    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("LuckyLottery");
    console.log(`LuckyLottery: ${deployment.address}`);

    const signers = await ethers.getSigners();
    const lotteryContract = await ethers.getContractAt("LuckyLottery", deployment.address);

    const tx = await lotteryContract.connect(signers[0]).startDraw();
    console.log(`Wait for tx:${tx.hash}...`);

    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

/**
 * Example:
 *   - npx hardhat --network localhost task:decrypt-points
 *   - npx hardhat --network sepolia task:decrypt-points
 */
task("task:decrypt-points", "Decrypts the user's encrypted points")
  .addOptionalParam("address", "Optionally specify the LuckyLottery contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address ? { address: taskArguments.address } : await deployments.get("LuckyLottery");
    console.log(`LuckyLottery: ${deployment.address}`);

    const signers = await ethers.getSigners();
    const lotteryContract = await ethers.getContractAt("LuckyLottery", deployment.address);

    const encryptedPoints = await lotteryContract.getEncryptedPoints(signers[0].address);

    if (encryptedPoints === ethers.ZeroHash) {
      console.log(`encrypted points: ${encryptedPoints}`);
      console.log("clear points    : 0");
      return;
    }

    const clearPoints = await fhevm.userDecryptEuint(
      FhevmType.euint32,
      encryptedPoints,
      deployment.address,
      signers[0],
    );

    console.log(`encrypted points: ${encryptedPoints}`);
    console.log(`clear points    : ${clearPoints}`);
  });
