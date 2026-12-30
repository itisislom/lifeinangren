import { CameraController } from "./core/CameraController";
import { GameLoop } from "./core/GameLoop";
import { Input } from "./core/Input";
import { SceneManager } from "./core/SceneManager";
import { loadSkyTextures } from "./core/skyTextures";
import { MapManager } from "./map/MapManager";
import { FlyController } from "./player/FlyController";
import { HeadBob, type HeadSway } from "./player/HeadBob";
import { WalkController } from "./player/WalkController";

async function start(): Promise<void> {
  const sceneManager = new SceneManager(document.body, await loadSkyTextures());
  const { camera, renderer, scene } = sceneManager;
  const map = await MapManager.load(scene, renderer);
  const { ground, startPose } = map;

  const cameraController = new CameraController(camera, renderer.domElement, startPose.yaw);
  const player = new WalkController(startPose, ground);
  const headBob = new HeadBob();
  const pilot = new FlyController(ground);
  const shadowFocus = camera.position.clone();
  let isFlying = false;
  const input = new Input({
    KeyN: () => {
      isFlying = !isFlying;
      if (isFlying) pilot.startFrom(camera.position);
      else player.placeAt(ground.nearestOpen(pilot));
    },
  });
  const sway: HeadSway = { up: 0, side: 0, roll: 0, pitch: 0 };
  const loop = new GameLoop(
    (dt) => {
      if (isFlying) {
        pilot.step(dt, input.move, cameraController.yaw, cameraController.pitch);
        return;
      }
      player.step(dt, input.move, cameraController.yaw);
      headBob.step(dt, player.speed, player.sideSpeed);
    },
    (alpha) => {
      if (isFlying) {
        pilot.writePosition(alpha, camera.position);
        cameraController.setSway(0, 0);
        map.update(camera.position);
        shadowFocus.copy(camera.position).setY(ground.getElevationAt(camera.position.x, camera.position.z));
        sceneManager.render(shadowFocus);
        return;
      }
      player.writeEyePosition(alpha, camera.position);
      headBob.read(alpha, sway);
      camera.position.x += Math.cos(cameraController.yaw) * sway.side;
      camera.position.y += sway.up;
      camera.position.z -= Math.sin(cameraController.yaw) * sway.side;
      cameraController.setSway(sway.pitch, sway.roll);
      map.update(camera.position);
      sceneManager.render();
    },
  );
  loop.start();
}

function showError(error: unknown): void {
  console.error(error);
  const message = document.createElement("p");
  message.className = "error";
  message.textContent = `Не удалось загрузить карту. ${error instanceof Error ? error.message : String(error)}`;
  document.body.append(message);
}

start().catch(showError);
