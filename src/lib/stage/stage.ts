import {
	DepthTexture,
	HalfFloatType,
	LinearFilter,
	Matrix4,
	PerspectiveCamera,
	Scene,
	UnsignedIntType,
	Vector2,
	Vector3,
	Vector4,
	WebGLRenderer,
	WebGLRenderTarget
} from 'three';
import type { Conditions, Place } from '$lib/entities/weather';
import { gsap } from '$lib/motion/gsap';
import type { Relief } from '$lib/places/terrain-format';
import { toLinear, type Sky } from '$lib/weather/sky';
import type { SkyPosition } from '$lib/weather/sun';
import {
	createBackdrop,
	createBolt,
	createLuminaries,
	createPrecipitation,
	createWind,
	direction,
	onOrbit
} from './atmosphere';
import { CLOUD_FRAGMENT, COMPOSITE_FRAGMENT, createNoise, FullscreenPass } from './clouds';
import { buildField, flatField, type Field } from './field';
import { createRelief, type Uniforms } from './relief';

export interface StageMoment {
	ms: number;
	place: Place;
	conditions: Conditions;
	sky: Sky;
	sun: SkyPosition;
	moon: SkyPosition;
	/** Local midnight before the moment. The path of the sun starts here. */
	dayStartMs: number;
	darkInk: boolean;
}

/** Where the model sits in the canvas, in CSS pixels. */
export interface StageFrame {
	x: number;
	y: number;
	diameter: number;
	/** How much higher the camera stands than normal, in radians. */
	tilt: number;
}

const FOV = 24;
const HALF_FOV = Math.tan((FOV * Math.PI) / 360);
const TURN = Math.PI * 2;
const BASE_TILT = 0.36;
/** The camera looks down from exactly above. */
const TOP = Math.PI / 2 - 0.002;
const MAX_ZOOM = 4;
const ACCENT = new Vector3(0.93, 0.13, 0.03);

// The values that follow the weather. Each frame moves them to the target.
type Blend = ReturnType<typeof blendFor>;

function blendFor({ conditions, sky, sun, place }: StageMoment) {
	const { kind } = conditions;
	const cloud = conditions.cloudPercent / 100;
	const wet = kind === 'rain' || kind === 'thunder' || kind === 'drizzle';
	const coverage =
		kind === 'thunder' ? Math.max(0.9, cloud) : wet || kind === 'snow' ? Math.max(0.74, cloud) : cloud;
	return {
		coverage: coverage < 0.07 ? 0 : 0.2 + coverage * 0.74,
		cloudBase: kind === 'thunder' ? 0.38 : 0.44,
		cloudTop: kind === 'thunder' ? 0.98 : wet ? 0.76 : 0.6 + coverage * 0.12,
		cloudDensity: kind === 'thunder' ? 34 : wet ? 26 : 19,
		fog: kind === 'fog' ? 1 : 0,
		rain:
			kind === 'thunder'
				? 0.9
				: kind === 'rain'
					? 0.42 + Math.min(0.58, conditions.rainMmPerHour / 6)
					: kind === 'drizzle'
						? 0.22
						: 0,
		snow: kind === 'snow' ? 0.4 + Math.min(0.6, conditions.snowMmPerHour / 2) : 0,
		snowCover: kind === 'snow' && conditions.tempC < 2 ? 0.9 : 0,
		wet: wet ? 1 : 0,
		storm: kind === 'thunder' ? 1 : 0,
		wind: Math.min(1, conditions.windKmh / 60),
		// The air cools by 6.5 degrees for each km. Snow stays below -2 degrees.
		freezeKm: place.elevationM / 1000 + (conditions.tempC + 2) / 6.5,
		lush: Math.min(1, Math.max(0, (conditions.humidityPercent - 22) / 42)),
		night: sky.night,
		stars:
			Math.min(1, Math.max(0, (-sun.altitude - 5) / 6)) *
			(1 - Math.min(1, coverage * 0.95)) *
			(kind === 'fog' ? 0 : 1)
	};
}

interface Quality {
	ratio: number;
	cloudScale: number;
}

export class Stage {
	private readonly renderer: WebGLRenderer;
	private readonly scene = new Scene();
	private readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 30);
	private readonly uniforms: Uniforms;
	private readonly relief;
	private readonly luminaries;
	private readonly rain;
	private readonly snow;
	private readonly bolt = createBolt();
	private readonly noise;
	private readonly clouds: FullscreenPass;
	private readonly composite: FullscreenPass;
	private readonly sceneTarget: WebGLRenderTarget;
	private readonly cloudTarget: WebGLRenderTarget;
	private readonly quality: Quality;

	private field: Field | null = null;
	private moment: StageMoment | null = null;
	private blend: Blend | null = null;
	private readonly colours: Record<string, Vector3>;
	private readonly sunDir = new Vector3(0.3, 0.8, 0.4);
	private readonly moonDir = new Vector3(0, -1, 0);
	private readonly windDir = new Vector2(0, 1);
	private dayStartMs = NaN;

	private width = 1;
	private height = 1;
	private frameBox: StageFrame = { x: 0, y: 0, diameter: 1, tilt: 0 };
	/** Values that GSAP or a drag moves. The camera looks at the ground at (x, z). */
	private readonly view = { yaw: 0.5, pitch: 0, plan: 0, scale: 0.86, zoom: 1, x: 0, z: 0 };
	private yawTarget = 0.5;
	private pitchTarget = 0;
	private sway = 0;
	private cameraYaw = 0;
	private exploring = false;
	/** 0 is a view from the side. 1 is a map: the camera looks from above. */
	flat = 0;

	private running = false;
	private moving = true;
	private handle = 0;
	private last = 0;
	private time = 0;
	private slowFrames = 0;
	private nextStrike = 0;
	private readonly flash = { glow: 0 };
	private morph: gsap.core.Timeline | null = null;

	/** Called after each frame, to move the labels in the page. */
	onFrame: (() => void) | null = null;

	constructor(canvas: HTMLCanvasElement, small: boolean) {
		this.renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
		this.renderer.autoClear = false;
		this.quality = {
			ratio: Math.min(window.devicePixelRatio, small ? 1.6 : 1.75),
			cloudScale: small ? 0.42 : 0.5
		};

		const colour = () => ({ value: new Vector3() });
		const flat = flatField();
		this.noise = createNoise(this.renderer, small ? 64 : 80);
		this.uniforms = {
			uFieldA: { value: flat },
			uFieldB: { value: flat },
			uSink: { value: 0 },
			uRise: { value: 1 },
			uNoise: { value: this.noise.texture },
			uDrift: { value: new Vector2() },
			uTime: { value: 0 },
			uFrame: { value: 0 },
			uCoverage: { value: 0 },
			uCloudBase: { value: 0.36 },
			uCloudTop: { value: 0.5 },
			uCloudDensity: { value: 20 },
			uCloudFade: { value: 1 },
			uCloudLit: colour(),
			uCloudShade: colour(),
			uFog: { value: 0 },
			uFlash: { value: new Vector4(0, 0.5, 0, 0) },
			uLight: colour(),
			uLightDir: { value: new Vector3(0, 1, 0) },
			uAmbient: colour(),
			uSkyTop: colour(),
			uSkyLow: colour(),
			uLabTop: colour(),
			uLabMid: colour(),
			uLabLow: colour(),
			uNight: { value: 0 },
			uStars: { value: 0 },
			// CSS pixels for each radian of the view.
			uStarScale: { value: 2000 },
			uWet: { value: 0 },
			uSnowCover: { value: 0 },
			uFreezeKm: { value: 9 },
			uHighestY: { value: 0 },
			uMinKm: { value: 0 },
			uRangeKm: { value: 1 },
			uContourKm: { value: 0.1 },
			uContour: { value: 0.16 },
			uLush: { value: 0.6 },
			uCity: { value: new Vector2(0.3, 0.5) },
			uWind: { value: this.windDir },
			uWindSpeed: { value: 0 },
			uSunScreen: { value: new Vector3() },
			uAspect: { value: 1 },
			uRatio: { value: this.quality.ratio },
			uInverseViewProjection: { value: new Matrix4() },
			uCamera: { value: this.camera.position }
		};
		this.colours = Object.fromEntries(
			['uLight', 'uAmbient', 'uCloudLit', 'uCloudShade', 'uLabTop', 'uLabMid', 'uLabLow'].map(
				(name) => [name, this.uniforms[name].value as Vector3]
			)
		);

		this.relief = createRelief(this.uniforms, ACCENT, {
			cells: small ? 224 : 320,
			shadowSteps: small ? 14 : 22,
			letter: small ? 0.17 : 0.13
		});
		this.luminaries = createLuminaries(this.uniforms);
		this.rain = createPrecipitation(this.uniforms, small ? 2600 : 5200, false);
		this.snow = createPrecipitation(this.uniforms, small ? 1800 : 3600, true);
		this.scene.add(
			createBackdrop(this.uniforms),
			this.relief.group,
			this.luminaries.group,
			createWind(this.uniforms, small ? 60 : 110),
			this.rain.mesh,
			this.snow.mesh,
			this.bolt.mesh
		);

		this.sceneTarget = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
		this.sceneTarget.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
		this.cloudTarget = new WebGLRenderTarget(1, 1, {
			type: HalfFloatType,
			depthBuffer: false,
			minFilter: LinearFilter,
			magFilter: LinearFilter
		});
		this.clouds = new FullscreenPass(
			{ ...this.uniforms, uDepth: { value: this.sceneTarget.depthTexture } },
			CLOUD_FRAGMENT,
			{ CLOUD_STEPS: small ? 26 : 44, LIGHT_STEPS: small ? 3 : 4 }
		);
		this.composite = new FullscreenPass(
			{
				uScene: { value: this.sceneTarget.texture },
				uClouds: { value: this.cloudTarget.texture },
				uCloudTexel: { value: new Vector2() },
				uFlash: this.uniforms.uFlash
			},
			COMPOSITE_FRAGMENT
		);
	}

	resize(width: number, height: number) {
		this.width = width;
		this.height = height;
		this.camera.aspect = width / height;
		this.uniforms.uAspect.value = width / height;
		this.uniforms.uStarScale.value = height / (2 * HALF_FOV);
		this.applyQuality();
		// A new size clears the canvas. Draw at once, or one empty frame shows.
		this.draw(0);
	}

	private applyQuality() {
		const { ratio, cloudScale } = this.quality;
		this.renderer.setPixelRatio(ratio);
		this.renderer.setSize(this.width, this.height, false);
		this.uniforms.uRatio.value = ratio;
		const w = Math.max(1, Math.floor(this.width * ratio));
		const h = Math.max(1, Math.floor(this.height * ratio));
		this.sceneTarget.setSize(w, h);
		const cw = Math.max(1, Math.floor(w * cloudScale));
		const ch = Math.max(1, Math.floor(h * cloudScale));
		this.cloudTarget.setSize(cw, ch);
		this.composite.material.uniforms.uCloudTexel.value.set(1 / cw, 1 / ch);
		this.invalidate();
	}

	setFrame(frame: StageFrame) {
		this.frameBox = frame;
		this.invalidate();
	}

	/** 0 is the oblique view. 1 is the map view from above, north up. */
	setPlan(plan: number) {
		this.view.plan = plan;
		this.invalidate();
	}

	/** Turn the model by a drag. Both values are in radians. */
	drag(yaw: number, pitch: number) {
		// The hand of the user wins against the turn of rise().
		gsap.killTweensOf(this, 'yawTarget');
		this.yawTarget += yaw;
		const highest = this.exploring ? this.pitchRoom : 0.62;
		this.pitchTarget = gsap.utils.clamp(-0.16, highest, this.pitchTarget + pitch);
		this.invalidate();
	}

	/** In the map mode, the user can look from above, zoom, and move the model. */
	setExploring(exploring: boolean) {
		if (exploring === this.exploring) return;
		this.exploring = exploring;
		if (exploring) return;
		this.pitchTarget = 0;
		this.glide({ zoom: 1, x: 0, z: 0 });
	}

	zoomBy(ratio: number) {
		this.glide({ zoom: gsap.utils.clamp(1, MAX_ZOOM, this.view.zoom * ratio) });
	}

	/** Look from above with north up, or from the side. */
	lookFromAbove(above: boolean) {
		gsap.killTweensOf(this, 'yawTarget');
		if (above) this.yawTarget = Math.round(this.yawTarget / TURN) * TURN;
		this.pitchTarget = above ? this.pitchRoom : 0;
		this.invalidate();
	}

	/** Follow two fingers. The ground at (x, y) between them stays below them. */
	pinch(ratio: number, twist: number, x: number, y: number, dx: number, dy: number) {
		const { view, frameBox } = this;
		gsap.killTweensOf(this, 'yawTarget');
		gsap.killTweensOf(view, 'zoom,x,z');
		const before = this.groundPerPixel;
		view.zoom = gsap.utils.clamp(1, MAX_ZOOM, view.zoom * ratio);
		const after = this.groundPerPixel;
		// A low camera sees the ground compressed.
		const depth = 1 / Math.max(0.35, Math.sin(this.tilt));
		const right = (x - frameBox.x) * (before - after) - dx * after;
		const near = ((y - frameBox.y) * (before - after) - dy * after) * depth;
		view.x += right * Math.cos(this.cameraYaw) + near * Math.sin(this.cameraYaw);
		view.z += near * Math.cos(this.cameraYaw) - right * Math.sin(this.cameraYaw);
		this.yawTarget += twist;
		view.yaw += twist;
		this.invalidate();
	}

	private glide(to: gsap.TweenVars) {
		gsap.to(this.view, {
			...to,
			duration: this.moving ? 0.6 : 0,
			ease: 'power3.out',
			overwrite: 'auto',
			onUpdate: () => this.invalidate()
		});
		this.invalidate();
	}

	private get groundPerPixel(): number {
		return 2 / (this.frameBox.diameter * this.view.scale * this.view.zoom);
	}

	/** The angle of the camera above the ground, without the scroll of the page. */
	private get tilt(): number {
		return Math.min(TOP, TOP - this.pitchRoom + this.view.pitch);
	}

	/** The pitch that puts the camera exactly above the model. */
	private get pitchRoom(): number {
		return TOP - BASE_TILT - this.frameBox.tilt + (this.blend?.coverage ?? 0) * 0.1;
	}

	/** The compass direction that the camera faces, in degrees. */
	get heading(): number {
		return (((-this.view.yaw * 180) / Math.PI) % 360 + 360) % 360;
	}

	setMoment(moment: StageMoment) {
		const first = this.moment === null;
		this.moment = moment;
		if (moment.dayStartMs !== this.dayStartMs || first) {
			this.dayStartMs = moment.dayStartMs;
			this.luminaries.setDay(moment.place, moment.dayStartMs);
		}
		this.luminaries.setMoon(moment.place, moment.ms);
		if (first || !this.moving) this.follow(1);
		this.invalidate();
	}

	/** Lower the present relief, before the new one arrives. */
	sink() {
		if (!this.field) return;
		this.morph?.progress(1);
		this.uniforms.uFieldA.value = this.uniforms.uFieldB.value;
		this.uniforms.uSink.value = 0;
		this.uniforms.uRise.value = 0;
		this.morph = gsap
			.timeline()
			.to(this.uniforms.uSink, { value: 1, duration: 0.9, ease: 'power2.inOut' })
			.to(this.relief.pin.scale, { x: 0, y: 0, z: 0, duration: 0.3, ease: 'power2.in' }, 0);
		this.settleWithoutMotion();
	}

	/** Raise the relief of the place that setMoment gave. Null people means no town lights. */
	rise(relief: Relief, population: number | null) {
		const field = buildField(relief);
		const old = this.field;
		const { uFieldB, uSink, uRise } = this.uniforms;
		this.field = field;
		// The timeline of sink() can still run. The new relief waits for it.
		const wait = this.morph ? Math.max(0, this.morph.duration() - this.morph.time()) : 0;
		if (!this.morph) {
			uSink.value = 1;
			uRise.value = 0;
		}
		const front = this.besideSun(field.yaw);
		const lastTurn = Math.round((this.yawTarget - front) / TURN) * TURN;
		const yaw = front + lastTurn + (old ? TURN : 0);
		const { pin } = this.relief;
		this.morph = gsap
			.timeline({ delay: wait * 0.8 })
			.add(() => {
				uFieldB.value = field.texture;
				this.uniforms.uHighestY.value = Math.max(field.highestY, 0.001);
				this.uniforms.uMinKm.value = field.minKm;
				this.uniforms.uRangeKm.value = field.rangeKm;
				this.uniforms.uContourKm.value = field.contourKm;
				const size = Math.log10(Math.max(1, (population ?? 0) / 4000));
				(this.uniforms.uCity.value as Vector2).set(
					gsap.utils.clamp(0.07, 0.72, 0.09 + size * 0.19),
					population === null ? 0 : gsap.utils.clamp(0.4, 0.85, 0.42 + size * 0.14)
				);
				pin.position.y = field.centreY;
			}, 0)
			.to(uRise, { value: 1, duration: 2.1, ease: 'power3.out' }, 0.02)
			.to(this, { yawTarget: yaw, duration: 2.4, ease: 'power2.inOut' }, 0)
			.to(this.view, { scale: 1, duration: 2.2, ease: 'power3.out' }, 0)
			.fromTo(
				pin.scale,
				{ x: 0, y: 0, z: 0 },
				{ x: 1, y: 1, z: 1, duration: 0.7, ease: 'power3.out' },
				1.3
			)
			.add(() => {
				old?.texture.dispose();
				this.morph = null;
			});
		this.settleWithoutMotion();
	}

	/** Turn a yaw away from a low sun, which would cover the model. */
	private besideSun(yaw: number): number {
		if (this.sunDir.y < -0.05 || this.sunDir.y > 0.7) return yaw;
		const sun = Math.atan2(this.sunDir.x, this.sunDir.z);
		const apart = gsap.utils.wrap(-Math.PI, Math.PI, yaw - sun);
		const least = 1.4;
		return Math.abs(apart) < least ? sun + (apart < 0 ? -least : least) : yaw;
	}

	private settleWithoutMotion() {
		if (this.moving) return;
		this.morph?.progress(1);
		this.view.yaw = this.yawTarget;
		this.invalidate();
	}

	/** Without motion, the stage draws a frame only after a change. */
	setMotion(moving: boolean) {
		this.moving = moving;
		if (!moving) {
			this.morph?.progress(1);
			this.view.yaw = this.yawTarget;
			this.view.pitch = this.pitchTarget;
			this.flash.glow = 0;
			this.follow(1);
		}
		this.invalidate();
	}

	start() {
		if (this.running) return;
		this.running = true;
		this.last = performance.now();
		this.handle = requestAnimationFrame(this.tick);
	}

	stop() {
		this.running = false;
		cancelAnimationFrame(this.handle);
		this.handle = 0;
	}

	private invalidate() {
		if (this.running && !this.handle) this.handle = requestAnimationFrame(this.tick);
	}

	private readonly tick = (now: number) => {
		this.handle = 0;
		if (!this.running) return;
		const elapsed = (now - this.last) / 1000;
		this.last = now;
		const dt = Math.min(0.05, elapsed);
		if (this.moving) {
			this.time += dt;
			this.follow(1 - Math.exp(-dt * 5));
			this.thunder();
			this.adapt(elapsed);
		}
		this.draw(dt);
		this.onFrame?.();
		if (this.moving) this.handle = requestAnimationFrame(this.tick);
	};

	/** Lower the resolution when the device cannot keep the frame rate. */
	private adapt(elapsed: number) {
		if (elapsed > 0.2 || this.time < 3) return;
		this.slowFrames = gsap.utils.clamp(0, 60, this.slowFrames + (elapsed > 0.024 ? 1 : -0.5));
		if (this.slowFrames < 60 || this.quality.ratio <= 0.7) return;
		this.slowFrames = 0;
		this.quality.ratio = Math.max(0.7, this.quality.ratio * 0.82);
		this.quality.cloudScale = Math.max(0.34, this.quality.cloudScale * 0.92);
		this.applyQuality();
	}

	/** Move all blended values toward the moment. 1 goes there at once. */
	private follow(k: number) {
		if (!this.moment) return;
		const { sky, sun, moon, conditions } = this.moment;
		const target = blendFor(this.moment);
		this.blend ??= target;
		for (const name of Object.keys(target) as (keyof Blend)[]) {
			this.blend[name] += (target[name] - this.blend[name]) * k;
		}
		const toward: [string, number[]][] = [
			['uLight', sky.light],
			['uAmbient', sky.ambient],
			['uCloudLit', sky.cloudLit],
			['uCloudShade', sky.cloudShade],
			['uLabTop', sky.top],
			['uLabMid', sky.mid],
			['uLabLow', sky.low]
		];
		const next = new Vector3();
		for (const [name, value] of toward) this.colours[name].lerp(next.fromArray(value), k);
		this.sunDir.lerp(direction(sun, next), k).normalize();
		this.moonDir.lerp(direction(moon, next), k).normalize();
		const to = ((conditions.windDeg + 180) * Math.PI) / 180;
		this.windDir.lerp(new Vector2(Math.sin(to), -Math.cos(to)), k);
		if (this.windDir.lengthSq() > 1e-4) this.windDir.normalize();
	}

	private thunder() {
		const storm = this.blend?.storm ?? 0;
		if (storm < 0.6 || this.time < this.nextStrike) return;
		// One flash with a weak echo, then a pause of 3 s or more. This stays
		// far below the three flashes in one second that can cause a seizure.
		this.nextStrike = this.time + gsap.utils.random(3, 7.5);
		const angle = Math.random() * Math.PI * 2;
		const radius = Math.random() * 0.6;
		const from = new Vector3(Math.cos(angle) * radius, 0.44, Math.sin(angle) * radius);
		const to = new Vector3(from.x + gsap.utils.random(-0.12, 0.12), 0.01, from.z + gsap.utils.random(-0.12, 0.12));
		this.uniforms.uFlash.value.set(from.x, 0.5, from.z, 0);
		this.bolt.strike(from, to, this.camera.position);
		gsap
			.timeline()
			.set(this.flash, { glow: 1 })
			.to(this.flash, { glow: 0.35, duration: 0.14, ease: 'power2.out' })
			.to(this.flash, { glow: 0.5, duration: 0.05 })
			.to(this.flash, { glow: 0, duration: 0.55, ease: 'power2.out' });
	}

	private draw(dt: number) {
		const { blend, uniforms } = this;
		if (!blend || !this.moment) return;

		this.placeCamera(dt);
		uniforms.uTime.value = this.time;
		uniforms.uFrame.value = this.moving ? (uniforms.uFrame.value + 1) % 64 : 0;
		uniforms.uCoverage.value = blend.coverage;
		uniforms.uCloudBase.value = blend.cloudBase;
		uniforms.uCloudTop.value = blend.cloudTop;
		uniforms.uCloudDensity.value = blend.cloudDensity;
		uniforms.uCloudFade.value = 1 - this.flat * 0.86;
		uniforms.uFog.value = blend.fog * (1 - this.flat * 0.7);
		uniforms.uNight.value = blend.night;
		uniforms.uStars.value = blend.stars;
		uniforms.uWet.value = blend.wet;
		uniforms.uSnowCover.value = blend.snowCover;
		uniforms.uFreezeKm.value = blend.freezeKm;
		uniforms.uLush.value = blend.lush;
		uniforms.uWindSpeed.value = blend.wind;
		uniforms.uContour.value = 0.17 + this.flat * 0.33;
		uniforms.uSkyTop.value.set(...toLinear(this.colours.uLabTop.toArray()));
		uniforms.uSkyLow.value.set(...toLinear(this.colours.uLabLow.toArray()));
		(uniforms.uDrift.value as Vector2).addScaledVector(this.windDir, dt * (0.006 + blend.wind * 0.075));

		// The sun lights the relief by day, and the moon by night.
		const moonlight = gsap.utils.clamp(0, 1, (-this.sunDir.y - 0.06) / 0.1);
		const light = uniforms.uLightDir.value as Vector3;
		if (moonlight > 0) {
			light.copy(this.moonDir);
			light.y = Math.max(light.y, 0.45);
			light.normalize();
		} else {
			light.copy(this.sunDir);
		}
		this.rain.setAmount(blend.rain < 0.03 ? 0 : blend.rain);
		this.snow.setAmount(blend.snow < 0.03 ? 0 : blend.snow);
		uniforms.uFlash.value.w = this.flash.glow;
		this.bolt.setGlow(this.flash.glow);

		const { relief, luminaries } = this;
		relief.windMarker.rotation.y = -Math.atan2(-this.windDir.x, this.windDir.y);
		relief.windMarker.visible = blend.wind > 0.02;
		relief.bezelInk.opacity = 0.85;
		const ink = this.moment.darkInk ? 0.025 : 0.92;
		relief.bezelInk.color.setRGB(ink, ink, ink * 1.1);
		for (const letter of relief.letters) letter.rotation.y = this.cameraYaw;
		luminaries.update(this.sunDir, this.moonDir, this.camera.position, blend.coverage, this.moment.darkInk);
		luminaries.group.visible = this.flat < 0.6;

		const sunPoint = this.project(onOrbit(this.sunDir, new Vector3()));
		uniforms.uSunScreen.value.set(
			sunPoint.x / this.width,
			1 - sunPoint.y / this.height,
			gsap.utils.clamp(0, 1, this.sunDir.y * 6 + 0.6) * (1 - blend.coverage * 0.8)
		);

		this.renderer.setRenderTarget(this.sceneTarget);
		this.renderer.clear();
		this.renderer.render(this.scene, this.camera);
		this.clouds.render(this.renderer, this.cloudTarget);
		this.composite.render(this.renderer, null);
	}

	private placeCamera(dt: number) {
		const { view, camera, frameBox } = this;
		if (this.moving) {
			const k = 1 - Math.exp(-dt * 7);
			view.yaw += (this.yawTarget - view.yaw) * k;
			view.pitch += (this.pitchTarget - view.pitch) * k;
			const sway = this.exploring ? 0 : Math.sin(this.time * 0.13) * 0.09;
			this.sway += (sway - this.sway) * k;
		} else {
			view.yaw = this.yawTarget;
			view.pitch = this.pitchTarget;
		}
		// The point that the camera looks at stays on the model.
		const reach = Math.hypot(view.x, view.z);
		const limit = 1 - 1 / view.zoom;
		if (reach > limit) {
			view.x *= limit / reach;
			view.z *= limit / reach;
		}
		const plan = smooth(view.plan);
		const { tilt } = this;
		this.flat = Math.max(plan, smooth(gsap.utils.clamp(0, 1, (tilt - 1.15) / 0.35)));
		const pitch = lerp(tilt, TOP, plan);
		const northUp = Math.round(view.yaw / TURN) * TURN;
		const yaw = lerp(view.yaw + this.sway * (1 - plan), northUp, plan);
		this.cameraYaw = yaw;
		const distance =
			this.height / (HALF_FOV * Math.max(1, frameBox.diameter * view.scale * view.zoom));
		const targetY = lerp(0.02, 0, plan);
		camera.position.set(
			view.x + Math.sin(yaw) * Math.cos(pitch) * distance,
			targetY + Math.sin(pitch) * distance,
			view.z + Math.cos(yaw) * Math.cos(pitch) * distance
		);
		camera.up.set(0, 1, 0);
		camera.lookAt(view.x, targetY, view.z);
		camera.near = Math.max(0.1, distance - 2.5);
		camera.far = distance + 2.5;
		camera.setViewOffset(
			this.width,
			this.height,
			this.width / 2 - frameBox.x,
			this.height / 2 - frameBox.y,
			this.width,
			this.height
		);
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
		(this.uniforms.uInverseViewProjection.value as Matrix4)
			.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
			.invert();
	}

	/** A world point in CSS pixels. */
	project(point: Vector3): Vector3 {
		point.project(this.camera);
		return point.set((point.x * 0.5 + 0.5) * this.width, (0.5 - point.y * 0.5) * this.height, point.z);
	}

	/** The sun, the moon, or the point where one of them will rise, in CSS pixels. */
	bodyAt(body: 'sun' | 'moon', rise: SkyPosition | null): Vector3 {
		const now = body === 'sun' ? this.sunDir : this.moonDir;
		return this.project(onOrbit(rise ? direction(rise) : now, new Vector3()));
	}

	/** The four compass letters in the page. */
	get letters(): Vector3[] {
		return this.relief.letters.map((letter) => this.project(letter.position.clone()));
	}

	/** The highest point of the relief in the page. */
	get peak(): { x: number; y: number; elevationM: number; opacity: number } | null {
		const peak = this.field?.peak;
		if (!peak) return null;
		const at = this.project(peak.position.clone());
		return { x: at.x, y: at.y, elevationM: peak.elevationM, opacity: this.morph ? 0 : 1 };
	}

	dispose() {
		this.stop();
		this.morph?.kill();
		this.scene.traverse((object) => {
			if ('geometry' in object) (object.geometry as { dispose(): void }).dispose();
			if ('material' in object) (object.material as { dispose(): void }).dispose();
		});
		this.clouds.dispose();
		this.composite.dispose();
		this.noise.dispose();
		this.sceneTarget.dispose();
		this.cloudTarget.dispose();
		this.renderer.dispose();
	}
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
