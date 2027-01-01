import { Car } from "./car/Car";
import { loadCarAssets } from "./car/carAssets";
import { CarRide } from "./car/CarRide";
import { findParkingSpot } from "./car/parkingSpot";
import { CameraController, type LookLimits } from "./core/CameraController";
import { GameLoop } from "./core/GameLoop";
import { Input } from "./core/Input";
import { SceneManager } from "./core/SceneManager";
import { loadSkyTextures } from "./core/skyTextures";
import { MapManager } from "./map/MapManager";
import { FlyController } from "./player/FlyController";
import { HeadBob, type HeadSway } from "./player/HeadBob";
import { WalkController } from "./player/WalkController";
import { GameCache } from "./offline/GameCache";
import { CoordinatePanel } from "./ui/CoordinatePanel";
import { LoadingScreen, showUpdateNotice } from "./ui/LoadingScreen";

const DRIVER_LOOK: LookLimits = {
  yaw: 2.5,
  lowestPitch: (yaw) => -0.95 + 0.55 * Math.min(Math.max((Math.abs(yaw) - 0.7) / 1.5, 0), 1),
};

async function start(): Promise<void> {
  const sceneManager = new SceneManager(document.body, await loadSkyTextures());
  const { camera, renderer, scene } = sceneManager;
  const map = await MapManager.load(scene, renderer, {
    coverMapWithShadow: (bounds, height) => sceneManager.coverMapWithShadow(bounds, height),
    refreshNearShadow: () => sceneManager.refreshNearShadow(),
  });
  const { ground, startPose } = map;

  const cameraController = new CameraController(camera, renderer.domElement, startPose.yaw);
  let ride: CarRide | null = null;
  const player = new WalkController(startPose, {
    ...ground,
    pushOut: (point, radius) => {
      ride?.car.pushOut(point, radius);
      ground.pushOut(point, radius);
    },
  });
  const headBob = new HeadBob();
  const pilot = new FlyController(ground);
  const shadowFocus = camera.position.clone();
  const coordinates = new CoordinatePanel(document.body, ground.getElevationAt);
  let isFlying = false;
  const input = new Input({
    KeyF: () => {
      if (!isFlying) ride?.toggle(camera.position, cameraController);
    },
    KeyK: () => coordinates.toggle(),
    KeyN: () => {
      if (ride?.isActive) return;
      isFlying = !isFlying;
      if (isFlying) pilot.startFrom(camera.position);
      else player.placeAt(ground.nearestOpen(pilot));
    },
  });
  const sway: HeadSway = { up: 0, side: 0, roll: 0, pitch: 0 };
  const drawWorld = (alpha: number): void => {
    const isRiding = ride?.isActive === true;
    const isCarMoving = ride !== null && (isRiding || !ride.car.isResting);
    ride?.render(alpha, camera, cameraController);
    sceneManager.setCabinView(isRiding);
    if (isRiding) {
      map.update(camera.position);
      sceneManager.render(camera.position, true);
      return;
    }
    if (isFlying) {
      pilot.writePosition(alpha, camera.position);
      cameraController.setSway(0, 0);
      map.update(camera.position);
      shadowFocus.copy(camera.position).setY(ground.getElevationAt(camera.position.x, camera.position.z));
      sceneManager.render(shadowFocus, isCarMoving);
      return;
    }
    player.writeEyePosition(alpha, camera.position);
    headBob.read(alpha, sway);
    camera.position.x += Math.cos(cameraController.yaw) * sway.side;
    camera.position.y += sway.up;
    camera.position.z -= Math.sin(cameraController.yaw) * sway.side;
    cameraController.setSway(sway.pitch, sway.roll);
    map.update(camera.position);
    sceneManager.render(camera.position, isCarMoving);
  };
  const stepRide = (dt: number): void => {
    if (!ride) return;
    const { originX, originZ } = ride.car.physics;
    if (ride.isActive || map.isReadyAt(originX, originZ)) ride.step(dt, input.move);
  };
  const loop = new GameLoop(
    (dt) => {
      if (isFlying) {
        pilot.step(dt, input.move, cameraController.yaw, cameraController.pitch);
        stepRide(dt);
        return;
      }
      stepRide(dt);
      if (ride?.isActive) return;
      player.step(dt, input.move, cameraController.yaw);
      headBob.step(dt, player.speed, player.sideSpeed);
    },
    (alpha) => {
      drawWorld(alpha);
      coordinates.update(camera);
    },
    (frameTime) => sceneManager.keepPace(frameTime),
  );
  loop.start();

  const assets = await loadCarAssets();
  const car = new Car(assets, map.drive, findParkingSpot(map.roads, startPose, map.drive));
  const carRide = new CarRide(
    car,
    assets.driver,
    ground,
    ({ yaw, pitch }) => cameraController.lookAt(yaw, pitch, DRIVER_LOOK),
    (spot, { yaw, pitch }) => {
      player.placeAt(spot);
      cameraController.lookAt(yaw, pitch);
    },
  );
  await renderer.compileAsync(car.model.root, camera, scene);
  scene.add(car.model.root);
  sceneManager.addMovingShadow(car.model.solidMeshes);
  ride = carRide;
}

function showError(error: unknown): void {
  console.error(error);
  const message = document.createElement("p");
  message.className = "error";
  message.textContent = `Не удалось загрузить карту. ${error instanceof Error ? error.message : String(error)}`;
  document.body.append(message);
}

async function run(): Promise<void> {
  const loading = new LoadingScreen(document.body);
  const cache = await GameCache.prepare((loaded, total) => loading.show(loaded, total));
  loading.hide();
  await start();
  cache?.watch(() => showUpdateNotice(document.body));
}

run().catch(showError);
