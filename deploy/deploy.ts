import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedLuckyLottery = await deploy("LuckyLottery", {
    from: deployer,
    log: true,
  });

  console.log(`LuckyLottery contract: `, deployedLuckyLottery.address);
};
export default func;
func.id = "deploy_luckyLottery"; // id required to prevent reexecution
func.tags = ["LuckyLottery"];
