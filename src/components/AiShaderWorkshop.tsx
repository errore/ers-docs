import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
  Sliders,
  Sparkles,
} from "lucide-react";

type LangCode = "zh-cn" | "en" | "fr";
type PresetId = "forward-toon" | "deferred-cel" | "mobile-simd" | "postprocess";
type MeshShape = "knot" | "sphere" | "gem";
type DemoStage = "typing" | "clicking" | "generating" | "ready";

interface ParamDef {
  key: "p1" | "p2" | "p3";
  label: Record<LangCode, string>;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

interface PresetDef {
  id: PresetId;
  accent: string;
  title: Record<LangCode, string>;
  prompt: Record<LangCode, string>;
  materialLabel: Record<LangCode, string>;
  fileName: string;
  docSlug: string;
  params: [ParamDef, ParamDef, ParamDef];
  code: string;
}

const PRESETS: PresetDef[] = [
  {
    id: "forward-toon",
    accent: "#B94747",
    title: {
      "zh-cn": "前向卡通",
      en: "Forward Toon",
      fr: "Toon Direct",
    },
    prompt: {
      "zh-cn": "做一个带边缘光和微风摆动的卡通材质",
      en: "Make a stylized toon shader with rim light and wind sway",
      fr: "Crée un shader toon avec rim light et effet de vent",
    },
    materialLabel: {
      "zh-cn": "M_StylizedToon · 前向渲染",
      en: "M_StylizedToon · Forward",
      fr: "M_StylizedToon · Direct",
    },
    fileName: "M_StylizedToon.ers.hlsl",
    docSlug: "pipelines-guide/#pc-forward",
    params: [
      {
        key: "p1",
        label: { "zh-cn": "明暗位置", en: "Shadow Cut", fr: "Seuil d'ombre" },
        min: 0.05,
        max: 0.85,
        step: 0.01,
        defaultValue: 0.42,
      },
      {
        key: "p2",
        label: { "zh-cn": "过渡柔和", en: "Softness", fr: "Douceur" },
        min: 0.005,
        max: 0.35,
        step: 0.005,
        defaultValue: 0.01,
      },
      {
        key: "p3",
        label: { "zh-cn": "微风摆动", en: "Wind Sway", fr: "Vent" },
        min: 0.0,
        max: 1.0,
        step: 0.02,
        defaultValue: 0.28,
      },
    ],
    code: `// @ers-material
// @asset /Game/ERS_Materials/M_StylizedToon
// @shading CustomLight
#include "/ERS/Material/ERSMaterialCommon.ush"

// @param(Group="Toon", Default=0.42)
float ShadowThreshold;
// @param(Group="Toon", Default=0.01)
float ShadowFeather;
// @param(Group="Wind", Default=0.28)
float WindAmplitude;

void CalcVertex(FMaterialVertexParameters Parameters, out float3 WorldPositionOffset)
{
    float Wave = sin(ResolvedView.GameTime * 2.4f + Parameters.WorldPosition.x * 0.06f);
    WorldPositionOffset = float3(0, 0, Wave * WindAmplitude * 12.0f);
}

void Main(FMaterialPixelParameters Parameters, out float3 EmissiveColor)
{
    float3 N = normalize(Parameters.WorldNormal);
    float3 V = normalize(Parameters.CameraVector);
    FERSLightInfo Sun = ERS_GetMainLight();

    float Band = ERS_SmoothStepBand(dot(N, Sun.L), ShadowThreshold, ShadowFeather) * Sun.Shadow;
    float Rim  = ERS_FresnelRim(N, V, 3.6f, 0.0f) * Band;
    float3 Lit = lerp(float3(0.22, 0.25, 0.42), float3(0.96, 0.88, 0.80), Band) * Sun.Color;
    Lit += ERS_GetIndirectDiffuse() * ERS_GetSSAO() + float3(1.0, 0.92, 0.78) * Rim;

    EmissiveColor = ERS_ApplyUnlitViewmode(Lit, float3(0.96, 0.88, 0.80));
}`,
  },
  {
    id: "deferred-cel",
    accent: "#16a34a",
    title: {
      "zh-cn": "延迟多阶 + Lumen",
      en: "Deferred Cel + Lumen",
      fr: "Cel Différé + Lumen",
    },
    prompt: {
      "zh-cn": "做一个多阶梯卡通材质，自然融入 Lumen 全局光",
      en: "Create a stepped cel material that blends with Lumen GI",
      fr: "Crée un matériau cel par paliers fusionné avec Lumen GI",
    },
    materialLabel: {
      "zh-cn": "M_DeferredCel · 延迟渲染",
      en: "M_DeferredCel · Deferred",
      fr: "M_DeferredCel · Différé",
    },
    fileName: "M_DeferredCel.ers.hlsl",
    docSlug: "pipelines-guide/#pc-deferred",
    params: [
      {
        key: "p1",
        label: { "zh-cn": "卡通色阶", en: "Cel Bands", fr: "Paliers Cel" },
        min: 0.15,
        max: 1.0,
        step: 0.05,
        defaultValue: 0.6,
      },
      {
        key: "p2",
        label: { "zh-cn": "Lumen 反弹", en: "Lumen Bounce", fr: "Rebond Lumen" },
        min: 0.0,
        max: 1.0,
        step: 0.02,
        defaultValue: 0.78,
      },
      {
        key: "p3",
        label: { "zh-cn": "主光亮度", en: "Key Boost", fr: "Lumière Clé" },
        min: 0.1,
        max: 0.8,
        step: 0.02,
        defaultValue: 0.34,
      },
    ],
    code: `// @ers-material
// @asset /Game/ERS_Materials/M_DeferredCel
// @shading DeferredCustomLight
// @deferred_style Style3

// @param(Group="Style", Default=0.60)
float CelBandControl;
// @param(Group="Lumen", Default=0.78)
float LumenDiffuseWeight;
// @param(Group="Light", Default=0.34)
float MainLightScale;

void Main(
    FMaterialPixelParameters Parameters,
    out float3 BaseColor,
    out float Roughness,
    out float DeferredStyleData,
    out float LightIntensity,
    out float LumenSpecIntensity,
    out float MainLightBrighterIntensity,
    out float LumenDiffuseAOIntensity)
{
    BaseColor = float3(0.32, 0.72, 0.56);
    Roughness = 0.48f;
    DeferredStyleData = saturate(CelBandControl);

    LightIntensity = 1.0f;
    LumenSpecIntensity = 0.65f;
    MainLightBrighterIntensity = saturate(MainLightScale);
    LumenDiffuseAOIntensity = saturate(LumenDiffuseWeight);
}`,
  },
  {
    id: "mobile-simd",
    accent: "#4646b9",
    title: {
      "zh-cn": "移动多光源",
      en: "Mobile Multi-Light",
      fr: "Mobile Multi-Lumières",
    },
    prompt: {
      "zh-cn": "做一个适配移动端的 4 盏彩色点光卡通材质",
      en: "Build a fast mobile toon shader lit by 4 colored lights",
      fr: "Crée un shader toon mobile rapide à 4 lumières colorées",
    },
    materialLabel: {
      "zh-cn": "M_MobileToon · 移动渲染",
      en: "M_MobileToon · Mobile",
      fr: "M_MobileToon · Mobile",
    },
    fileName: "M_MobileToon.ers.hlsl",
    docSlug: "pipelines-guide/#mobile-forward",
    params: [
      {
        key: "p1",
        label: { "zh-cn": "彩灯强度", en: "Light Boost", fr: "Intensité" },
        min: 0.35,
        max: 1.8,
        step: 0.05,
        defaultValue: 1.0,
      },
      {
        key: "p2",
        label: { "zh-cn": "色带柔和", en: "Band Smooth", fr: "Lissage" },
        min: 0.005,
        max: 0.35,
        step: 0.005,
        defaultValue: 0.02,
      },
      {
        key: "p3",
        label: { "zh-cn": "高光范围", en: "Highlight", fr: "Spéculaire" },
        min: 0.05,
        max: 0.6,
        step: 0.01,
        defaultValue: 0.24,
      },
    ],
    code: `// @ers-material
// @asset /Game/ERS_Materials/M_MobileToon
// @shading CustomLight
#include "/ERS/Material/ERSMaterialCommon.ush"

// @param(Group="Mobile", Default=1.0)
float LightBoost;
// @param(Group="Toon", Default=0.02)
float ToonSmooth;
// @param(Group="Toon", Default=0.24)
float SpecSmoothness;

void Main(FMaterialPixelParameters Parameters, out float3 EmissiveColor)
{
    float3 N = normalize(Parameters.WorldNormal);
    float3 V = normalize(Parameters.CameraVector);

#if defined(SHADING_PATH_MOBILE) && SHADING_PATH_MOBILE
    FERSMobileLocalLights4 ML = ERS_GetMobileLocalLights4();
    float4 NoL4 = ML.DirX * N.x + ML.DirY * N.y + ML.DirZ * N.z;
    float4 Hx = ML.DirX + V.x, Hy = ML.DirY + V.y, Hz = ML.DirZ + V.z;
    float4 Inv = rsqrt(Hx * Hx + Hy * Hy + Hz * Hz + 1e-4f);
    float4 HoN4 = saturate((Hx * N.x + Hy * N.y + Hz * N.z) * Inv);

    float4 Diff4 = smoothstep(-ToonSmooth, ToonSmooth, NoL4);
    float4 Spec4 = smoothstep(1.0f - SpecSmoothness - ToonSmooth, 1.0f - SpecSmoothness, HoN4);
    float4 W = (Diff4 + Spec4 * 0.7f) * ML.Intensity * LightBoost;
    float3 Direct = float3(dot(W, ML.ColorR), dot(W, ML.ColorG), dot(W, ML.ColorB));
#endif
    EmissiveColor = ERS_ApplyUnlitViewmode(Direct + ERS_GetIndirectDiffuse(), float3(0.85, 0.85, 0.92));
}`,
  },
  {
    id: "postprocess",
    accent: "#b45309",
    title: {
      "zh-cn": "漫画网点后处理",
      en: "Comic PostProcess",
      fr: "PostProcess BD",
    },
    prompt: {
      "zh-cn": "加一个漫画网点、墨线描边和 RGB 印刷错版后处理",
      en: "Add comic halftone dots, ink outline, and RGB print shift",
      fr: "Ajoute trame BD, contour encre et décalage RGB",
    },
    materialLabel: {
      "zh-cn": "M_ComicPost · 后期处理",
      en: "M_ComicPost · PostProcess",
      fr: "M_ComicPost · PostProcess",
    },
    fileName: "M_ComicPost.ers.hlsl",
    docSlug: "advanced-modes/#postprocess",
    params: [
      {
        key: "p1",
        label: { "zh-cn": "网点密度", en: "Dot Scale", fr: "Densité" },
        min: 18.0,
        max: 72.0,
        step: 2.0,
        defaultValue: 42.0,
      },
      {
        key: "p2",
        label: { "zh-cn": "墨线描边", en: "Ink Edge", fr: "Contour" },
        min: 0.0,
        max: 1.0,
        step: 0.02,
        defaultValue: 0.78,
      },
      {
        key: "p3",
        label: { "zh-cn": "印刷错版", en: "RGB Shift", fr: "Décalage RGB" },
        min: 0.0,
        max: 1.0,
        step: 0.02,
        defaultValue: 0.6,
      },
    ],
    code: `// @ers-material
// @asset /Game/ERS_Materials/M_ComicPost
// @domain PostProcess

// @param(Group="Halftone", Default=42.0)
float HalftoneScale;
// @param(Group="Outline", Default=0.78)
float InkOutline;
// @param(Group="Comic Print", Default=0.60)
float ChromaticShift;

void Main(FMaterialPixelParameters Parameters, out float3 EmissiveColor)
{
    float2 ViewportUV = GetViewportUV(Parameters);
    float2 AspectUV   = ViewportUV * float2(View.ViewSizeAndInvSize.x * View.ViewSizeAndInvSize.w, 1.0f);
    float2 ShiftUV    = float2(ChromaticShift * 0.006f, 0.0f);

    float  SceneR = SceneTextureLookup(ViewportUVToBufferUV(ViewportUV + ShiftUV), 14, false).r;
    float  SceneG = SceneTextureLookup(ViewportUVToBufferUV(ViewportUV), 14, false).g;
    float  SceneB = SceneTextureLookup(ViewportUVToBufferUV(ViewportUV - ShiftUV), 14, false).b;
    float3 SceneCol = float3(SceneR, SceneG, SceneB);

    float  Luma = dot(SceneCol, float3(0.299, 0.587, 0.114));
    float2 Grid = frac(AspectUV * HalftoneScale) - 0.5f;
    float  Dots = step(length(Grid), (1.0f - Luma) * 0.42f);

    EmissiveColor = lerp(SceneCol, SceneCol * 0.30f, Dots * InkOutline);
}`,
  },
];

const UI_TEXT: Record<
  LangCode,
  {
    promptPlaceholder: string;
    send: string;
    replay: string;
    copy: string;
    copied: string;
    stageTyping: string;
    stageSending: string;
    stageGenerating: string;
    stageReady: string;
    waitingCode: string;
    writingCode: string;
    readyCode: string;
    dragHint: string;
    paramsReady: string;
    paramsWaiting: string;
    openDocs: string;
    shapeKnot: string;
    shapeSphere: string;
    shapeGem: string;
  }
> = {
  "zh-cn": {
    promptPlaceholder: "输入想要的材质风格...",
    send: "发送",
    replay: "重播演示",
    copy: "复制源码",
    copied: "已复制",
    stageTyping: "输入想法...",
    stageSending: "发送指令",
    stageGenerating: "AI 正在编写并编译 HLSL...",
    stageReady: "原生 UE 材质已就绪",
    waitingCode: "等待发送指令后自动生成着色器...",
    writingCode: "AI 正在后台编写 HLSL 并热重载进 UE...",
    readyCode: "悬停可查看生成的 HLSL 源码",
    dragHint: "拖拽旋转",
    paramsReady: "材质参数（实时可调）",
    paramsWaiting: "材质编译完成后将自动出现可调参数...",
    openDocs: "查看模板文档",
    shapeKnot: "环面结",
    shapeSphere: "球体",
    shapeGem: "多面体",
  },
  en: {
    promptPlaceholder: "Describe the material look...",
    send: "Send",
    replay: "Replay",
    copy: "Copy HLSL",
    copied: "Copied",
    stageTyping: "Typing prompt...",
    stageSending: "Sending...",
    stageGenerating: "AI writing & compiling HLSL...",
    stageReady: "Native UE Material Ready",
    waitingCode: "Shader code will generate once sent...",
    writingCode: "Writing HLSL and hot-reloading into UE...",
    readyCode: "Hover to inspect generated HLSL",
    dragHint: "Drag to orbit",
    paramsReady: "Material Parameters (Live)",
    paramsWaiting: "Simple controls appear once compiled...",
    openDocs: "Template Docs",
    shapeKnot: "Knot",
    shapeSphere: "Sphere",
    shapeGem: "Faceted",
  },
  fr: {
    promptPlaceholder: "Décrivez le rendu souhaité...",
    send: "Envoyer",
    replay: "Rejouer",
    copy: "Copier HLSL",
    copied: "Copié",
    stageTyping: "Saisie du prompt...",
    stageSending: "Envoi...",
    stageGenerating: "Rédaction & compilation HLSL...",
    stageReady: "Matériau UE natif prêt",
    waitingCode: "Le shader sera généré après l'envoi...",
    writingCode: "Génération HLSL et rechargement UE...",
    readyCode: "Survolez pour lire le HLSL généré",
    dragHint: "Pivoter",
    paramsReady: "Paramètres simples (En direct)",
    paramsWaiting: "Les réglages apparaîtront après compilation...",
    openDocs: "Voir le modèle",
    shapeKnot: "Tore",
    shapeSphere: "Sphère",
    shapeGem: "Facetté",
  },
};

const VERTEX_SHADER = `
  uniform float uTime;
  uniform int uMode;
  uniform float uP3;
  uniform float uReveal;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;

  void main() {
    vLocalPos = position;
    vec3 pos = position;
    vec3 norm = normal;

    if (uMode == 0 && uReveal > 0.05) {
      float wave = sin(uTime * 2.6 + pos.x * 2.8 + pos.y * 1.9) * uP3 * 0.14 * uReveal;
      float ripple = cos(uTime * 2.1 + pos.z * 3.1) * uP3 * 0.08 * uReveal;
      pos += norm * (wave + ripple * 0.5);
    }

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormal = normalize(mat3(modelMatrix) * norm);
    vViewDir = normalize(cameraPosition - worldPosition.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  uniform float uTime;
  uniform int uMode;
  uniform float uP1;
  uniform float uP2;
  uniform float uP3;
  uniform float uReveal;
  uniform vec2 uResolution;

  varying vec3 vNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vViewDir;

  float ersSmoothStepBand(float val, float threshold, float feather) {
    float hf = max(feather, 0.001);
    return smoothstep(threshold - hf, threshold + hf, val);
  }

  float ersSteppedRamp(float val, float steps, float feather) {
    float s = max(floor(steps), 1.0);
    float scaled = clamp(val, 0.0, 1.0) * s;
    float fracPart = fract(scaled);
    float soft = ersSmoothStepBand(fracPart, 0.5, feather);
    return (floor(scaled) + soft) / s;
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);
    // Gentle non-repeating multi-harmonic main light drift for living shading dynamics
    float lx = 0.64 + sin(uTime * 0.62) * 0.30 + cos(uTime * 1.13) * 0.12;
    float ly = 0.72 + cos(uTime * 0.49) * 0.24 + sin(uTime * 0.91) * 0.09;
    float lz = 0.58 + sin(uTime * 0.37 + 1.4) * 0.22;
    vec3 L = normalize(vec3(lx, ly, lz));
    float NoL = dot(N, L);
    float NoV = clamp(dot(N, V), 0.0, 1.0);
    vec3 H = normalize(L + V);
    float NoH = clamp(dot(N, H), 0.0, 1.0);

    // Raw neutral clay state before AI shader finishes compiling
    float clayDiff = clamp(NoL * 0.5 + 0.5, 0.0, 1.0);
    float clayRim = pow(1.0 - NoV, 2.6) * 0.25;
    vec3 clayCol = mix(vec3(0.16, 0.16, 0.17), vec3(0.36, 0.35, 0.34), clayDiff) + vec3(clayRim);

    vec3 col = vec3(0.0);

    if (uMode == 0) {
      float band = ersSmoothStepBand(NoL * 0.5 + 0.5, uP1, uP2);
      vec3 shadowCol = vec3(0.24, 0.23, 0.38);
      vec3 midCol = vec3(0.84, 0.36, 0.34);
      vec3 litCol = vec3(0.98, 0.87, 0.78);
      vec3 base = mix(shadowCol, mix(midCol, litCol, 0.72), band);
      float spec = smoothstep(0.90, 0.94, NoH) * band * 0.45;
      float rim = pow(1.0 - NoV, 3.2) * (0.25 + 0.75 * band);
      vec3 bounce = vec3(0.14, 0.16, 0.26) * (0.5 - 0.5 * N.y);
      col = base + bounce + vec3(1.0, 0.95, 0.85) * (rim * 0.75 + spec);
    } else if (uMode == 1) {
      float numSteps = floor(uP1 * 5.0) + 1.0;
      float ramp = ersSteppedRamp(NoL * 0.5 + 0.5, numSteps, 0.015);
      float mainBoost = clamp(uP3 * 2.6, 0.4, 2.2);
      vec3 albedo = vec3(0.20, 0.68, 0.48);
      vec3 shadowTint = vec3(0.09, 0.20, 0.24);
      vec3 direct = mix(shadowTint, albedo * vec3(1.05, 1.02, 0.92), ramp) * mainBoost;
      vec3 skyGI = vec3(0.35, 0.52, 0.78) * max(N.y, 0.0);
      vec3 floorGI = vec3(0.88, 0.42, 0.28) * max(-N.y, 0.0);
      vec3 lumenGI = (skyGI * 0.42 + floorGI * 0.55) * uP2 * albedo;
      float celSpec = ersSteppedRamp(pow(NoH, 12.0), 2.0, 0.08) * 0.38 * ramp;
      col = direct * 0.78 + lumenGI + vec3(0.95, 1.0, 0.96) * celSpec;
    } else if (uMode == 2) {
      float t = uTime * 0.9;
      vec3 p0 = vec3(cos(t) * 2.4, sin(t * 0.7) * 1.4, sin(t) * 2.4);
      vec3 p1 = vec3(cos(t + 1.57) * 2.4, cos(t * 0.9) * 1.3, sin(t + 1.57) * 2.4);
      vec3 p2 = vec3(cos(t + 3.14) * 2.4, -sin(t * 0.8) * 1.5, sin(t + 3.14) * 2.4);
      vec3 p3 = vec3(cos(t + 4.71) * 2.4, -cos(t * 0.6) * 1.2, sin(t + 4.71) * 2.4);
      vec3 l0 = normalize(p0 - vWorldPos);
      vec3 l1 = normalize(p1 - vWorldPos);
      vec3 l2 = normalize(p2 - vWorldPos);
      vec3 l3 = normalize(p3 - vWorldPos);
      vec4 dirX = vec4(l0.x, l1.x, l2.x, l3.x);
      vec4 dirY = vec4(l0.y, l1.y, l2.y, l3.y);
      vec4 dirZ = vec4(l0.z, l1.z, l2.z, l3.z);
      vec4 nol4 = dirX * N.x + dirY * N.y + dirZ * N.z;
      vec4 hx = dirX + V.x;
      vec4 hy = dirY + V.y;
      vec4 hz = dirZ + V.z;
      vec4 invLen = inversesqrt(hx * hx + hy * hy + hz * hz + 1e-4);
      vec4 hon4 = clamp((hx * N.x + hy * N.y + hz * N.z) * invLen, 0.0, 1.0);
      vec4 diff4 = smoothstep(-uP2, uP2, nol4);
      float s0 = 1.0 - uP3 - uP2;
      float s1 = 1.0 - uP3;
      vec4 spec4 = smoothstep(s0, s1, hon4) * step(0.05, diff4);
      vec4 weights = (diff4 * 0.72 + spec4 * 0.65);
      vec4 colR = vec4(0.92, 0.22, 0.36, 0.98);
      vec4 colG = vec4(0.32, 0.84, 0.42, 0.74);
      vec4 colB = vec4(0.34, 0.56, 0.96, 0.26);
      vec3 direct = vec3(dot(weights, colR), dot(weights, colG), dot(weights, colB));
      col = vec3(0.10, 0.11, 0.16) + direct * (0.58 * uP1);
    } else {
      // Comic PostProcess: Rich comic-paper palette + aspect-normalized circular halftone + vivid CMY/RGB print misregistration
      vec3 shiftAxis = normalize(cross(V, vec3(0.0, 1.0, 0.0)));
      float splitAmt = uP3 * 0.28;

      // Per-channel offset shadow terminators (creates crisp red/cyan misregistration band right across the sphere!)
      float bandC = ersSmoothStepBand(dot(N, normalize(L - shiftAxis * splitAmt)) * 0.5 + 0.5, 0.50, 0.014);
      float bandM = ersSmoothStepBand(dot(N, normalize(L + shiftAxis * splitAmt)) * 0.5 + 0.5, 0.50, 0.014);
      float bandK = ersSmoothStepBand(NoL * 0.5 + 0.5, 0.50, 0.014);

      // Rich comic-book paper & ink tones (zero white blowout)
      vec3 paperLit = vec3(0.92, 0.80, 0.60);
      vec3 paperMid = vec3(0.84, 0.48, 0.34);
      vec3 paperShadow = vec3(0.19, 0.17, 0.30);

      // Base cel with warm midtone
      float midBand = ersSmoothStepBand(NoL * 0.5 + 0.5, 0.32, 0.015);
      vec3 comic = mix(paperShadow, mix(paperMid, paperLit, bandK), midBand);

      // Vivid subtractive-style misregistration fringes along the shadow terminator
      float redFringe = clamp(bandM - bandK, 0.0, 1.0);
      float cyanFringe = clamp(bandC - bandK, 0.0, 1.0);
      comic = mix(comic, vec3(0.92, 0.22, 0.30), redFringe * 0.88);
      comic = mix(comic, vec3(0.10, 0.72, 0.88), cyanFringe * 0.88);

      // Aspect-normalized 1:1 circular screen-space halftone dots (3 offset CMYK-style ink plates)
      vec2 squareUv = gl_FragCoord.xy / max(uResolution.y, 1.0);
      vec2 shiftUv = vec2(0.018, -0.010) * uP3;
      float shadowWeight = 1.0 - bandK;
      float dotRadius = 0.06 + shadowWeight * 0.33;

      vec2 gridK = fract(squareUv * uP1) - 0.5;
      vec2 gridM = fract((squareUv + shiftUv) * uP1) - 0.5;
      vec2 gridC = fract((squareUv - shiftUv) * uP1) - 0.5;

      float dotsK = smoothstep(dotRadius + 0.025, dotRadius - 0.025, length(gridK));
      float dotsM = smoothstep(dotRadius + 0.025, dotRadius - 0.025, length(gridM));
      float dotsC = smoothstep(dotRadius + 0.025, dotRadius - 0.025, length(gridC));

      // Apply offset magenta & cyan dot plates first, then crisp dark ink dots on top
      float dotMask = smoothstep(0.15, 0.85, shadowWeight + 0.18);
      comic = mix(comic, vec3(0.88, 0.20, 0.36), dotsM * dotMask * 0.55 * uP3);
      comic = mix(comic, vec3(0.08, 0.68, 0.86), dotsC * dotMask * 0.55 * uP3);
      comic = mix(comic, vec3(0.11, 0.09, 0.16), dotsK * dotMask * (0.45 + 0.35 * uP2));

      // Bold comic ink silhouette outline + subtle crisp color-plate edge offset
      float edge = smoothstep(0.30, 0.19, NoV) * uP2;
      float rimZone = smoothstep(0.42, 0.26, NoV) * (1.0 - edge);
      float side = dot(N, shiftAxis);
      comic = mix(comic, vec3(0.92, 0.22, 0.30), smoothstep(0.15, 0.8, side) * rimZone * uP3 * 0.72);
      comic = mix(comic, vec3(0.10, 0.72, 0.88), smoothstep(0.15, 0.8, -side) * rimZone * uP3 * 0.72);

      col = mix(comic, vec3(0.06, 0.05, 0.09), edge);
    }

    if (uMode != 3) {
      col = col / (col + vec3(0.28)) * 1.24;
    }

    // Smooth vertical sweep reveal from neutral clay -> stylized shader with glowing scanline
    float sweepPos = mix(-1.55, 1.55, uReveal);
    float mask = smoothstep(sweepPos + 0.18, sweepPos - 0.18, vLocalPos.y);
    float scanGlow = smoothstep(0.18, 0.0, abs(vLocalPos.y - sweepPos)) * step(0.01, uReveal) * step(uReveal, 0.99);
    vec3 finalCol = mix(clayCol, clamp(col, 0.0, 1.0), mask) + vec3(0.98, 0.85, 0.56) * scanGlow * 0.85;

    gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
  }
`;

function highlightHlslLine(line: string): React.ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith("// @")) {
    return <span className="text-[#E5C07B]">{line}</span>;
  }
  if (trimmed.startsWith("//")) {
    return <span className="text-[#78756D] italic">{line}</span>;
  }
  if (trimmed.startsWith("#")) {
    return <span className="text-[#C678DD]">{line}</span>;
  }

  const tokens = line.split(
    /(\b(?:void|float|float2|float3|float4|uint|bool|out|return|if|else|for|struct|FERSLightInfo|FERSMobileLocalLights4|FMaterialPixelParameters|FMaterialVertexParameters|ERS_GetMainLight|ERS_SmoothStepBand|ERS_FresnelRim|ERS_GetIndirectDiffuse|ERS_GetSSAO|ERS_ApplyUnlitViewmode|ERS_GetMobileLocalLights4|SceneTextureLookup|GetViewportUV|ViewportUVToBufferUV|ResolvedView)\b|"[^"]*")/g
  );

  return tokens.map((tok, i) => {
    if (!tok) return null;
    if (tok.startsWith('"') && tok.endsWith('"')) {
      return (
        <span key={i} className="text-[#98C379]">
          {tok}
        </span>
      );
    }
    if (
      /^(void|float|float2|float3|float4|uint|bool|out|return|if|else|for|struct)$/.test(
        tok
      )
    ) {
      return (
        <span key={i} className="text-[#E06C75]">
          {tok}
        </span>
      );
    }
    if (
      /^(FERSLightInfo|FERSMobileLocalLights4|FMaterialPixelParameters|FMaterialVertexParameters|ResolvedView)$/.test(
        tok
      )
    ) {
      return (
        <span key={i} className="text-[#E5C07B]">
          {tok}
        </span>
      );
    }
    if (
      /^(ERS_|SceneTextureLookup|GetViewportUV|ViewportUVToBufferUV)/.test(tok)
    ) {
      return (
        <span key={i} className="text-[#61AFEF]">
          {tok}
        </span>
      );
    }
    return <span key={i}>{tok}</span>;
  });
}

function AiShaderWorkshopInner({ lang = "en" }: { lang?: string }) {
  const safeLang: LangCode =
    lang === "zh-cn" || lang === "fr" || lang === "en" ? lang : "en";
  const t = UI_TEXT[safeLang];

  const [presetIdx, setPresetIdx] = useState(0);
  const preset = PRESETS[presetIdx];
  const [shape, setShape] = useState<MeshShape>("sphere");

  const [values, setValues] = useState<{ p1: number; p2: number; p3: number }>({
    p1: preset.params[0].defaultValue,
    p2: preset.params[1].defaultValue,
    p3: preset.params[2].defaultValue,
  });

  // 4-stage demo state: typing -> clicking -> generating -> ready
  const [runId, setRunId] = useState(0);
  const [hasEnteredView, setHasEnteredView] = useState(false);
  const [stage, setStage] = useState<DemoStage>("typing");
  const [typedLen, setTypedLen] = useState(0);
  const [cursorPressed, setCursorPressed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const codeBlockRef = useRef<HTMLDivElement | null>(null);
  const codeTrackRef = useRef<HTMLDivElement | null>(null);
  const codeHoverRef = useRef<boolean>(false);
  const codeScrollOffsetRef = useRef<number>(0);
  const stageRef = useRef<DemoStage>("typing");
  const targetRevealRef = useRef<number>(0);
  const currentRevealRef = useRef<number>(0);

  const uniformsRef = useRef<{
    uTime: { value: number };
    uMode: { value: number };
    uP1: { value: number };
    uP2: { value: number };
    uP3: { value: number };
    uReveal: { value: number };
    uResolution: { value: THREE.Vector2 };
  } | null>(null);
  const meshRef = useRef<THREE.Mesh | null>(null);

  const fullPrompt = preset.prompt[safeLang];
  const codeLines = useMemo(() => preset.code.split("\n"), [preset]);

  // Start the demo automatically once the workshop enters the viewport
  useEffect(() => {
    const el = rootRef.current;
    if (!el) {
      setHasEnteredView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHasEnteredView(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Keep stageRef synced for RAF loops
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  // Continuous smooth RAF auto-scroll for faded HLSL code (brisk while generating, calm ambient loop when ready, pauses on hover)
  useEffect(() => {
    codeScrollOffsetRef.current = 0;
    if (codeTrackRef.current) {
      codeTrackRef.current.style.transform = "translate3d(0, 0, 0)";
    }

    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const curStage = stageRef.current;
      const track = codeTrackRef.current;
      const single = codeBlockRef.current;
      if (!track || !single) return;

      if (curStage === "typing" || curStage === "clicking") {
        codeScrollOffsetRef.current = 0;
        track.style.transform = "translate3d(0, 0, 0)";
        return;
      }

      if (!codeHoverRef.current) {
        const speedPxPerSec = curStage === "generating" ? 88 : 22;
        const singleHeight = single.offsetHeight;
        if (singleHeight > 0) {
          codeScrollOffsetRef.current =
            (codeScrollOffsetRef.current + speedPxPerSec * dt) % singleHeight;
          track.style.transform = `translate3d(0, -${codeScrollOffsetRef.current.toFixed(1)}px, 0)`;
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [presetIdx, runId]);

  // Choreograph unhurried 4-stage sequence:
  // 1. typing (~1.5s) -> 2. clicking (virtual cursor glides ~0.55s & clicks Send)
  // -> 3. generating (~2.3s: faded HLSL auto-scrolls + WebGL sweep reveal) -> 4. ready (simple parameters fade in + gentle ambient code scroll)
  useEffect(() => {
    if (!hasEnteredView) return;

    let cancelled = false;
    const timers: number[] = [];
    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timers.push(id);
    };

    setStage("typing");
    setTypedLen(0);
    setCursorPressed(false);
    targetRevealRef.current = 0;
    currentRevealRef.current = 0;

    const chars = Array.from(fullPrompt);
    const totalTypingMs = Math.min(1850, Math.max(1250, chars.length * 72));
    const intervalMs = Math.max(32, Math.floor(totalTypingMs / Math.max(chars.length, 1)));

    let idx = 0;
    const typeInterval = window.setInterval(() => {
      if (cancelled) return;
      idx += 1;
      setTypedLen(idx);
      if (idx >= chars.length) {
        window.clearInterval(typeInterval);
        // Stage 2: Virtual cursor glides smoothly onto Send button & clicks
        schedule(() => setStage("clicking"), 240);
        schedule(() => setCursorPressed(true), 840);
        schedule(() => setCursorPressed(false), 1040);
        // Stage 3: Faded HLSL starts scrolling + WebGL wipe sweep begins
        schedule(() => {
          setStage("generating");
          targetRevealRef.current = 1;
        }, 1220);
        // Stage 4: Ready + simple parameters fade in
        schedule(() => {
          setStage("ready");
        }, 3550);
      }
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(typeInterval);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [presetIdx, runId, hasEnteredView, fullPrompt]);

  const selectPreset = (nextIdx: number) => {
    const next = PRESETS[nextIdx];
    setPresetIdx(nextIdx);
    setValues({
      p1: next.params[0].defaultValue,
      p2: next.params[1].defaultValue,
      p3: next.params[2].defaultValue,
    });
    setHasEnteredView(true);
    setRunId((r) => r + 1);
  };

  const replayDemo = () => {
    setHasEnteredView(true);
    setRunId((r) => r + 1);
  };

  const jumpToGenerate = () => {
    if (stage === "typing" || stage === "clicking") {
      setTypedLen(Array.from(fullPrompt).length);
      setStage("generating");
      targetRevealRef.current = 1;
      window.setTimeout(() => setStage("ready"), 2200);
    } else {
      replayDemo();
    }
  };

  // Sync shader uniforms
  useEffect(() => {
    if (!uniformsRef.current) return;
    uniformsRef.current.uMode.value = presetIdx;
    uniformsRef.current.uP1.value = values.p1;
    uniformsRef.current.uP2.value = values.p2;
    uniformsRef.current.uP3.value = values.p3;
  }, [presetIdx, values]);

  // Swap 3D geometry
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const oldGeo = mesh.geometry;
    if (shape === "knot") {
      mesh.geometry = new THREE.TorusKnotGeometry(0.92, 0.31, 180, 32);
    } else if (shape === "sphere") {
      mesh.geometry = new THREE.IcosahedronGeometry(1.2, 6);
    } else {
      mesh.geometry = new THREE.IcosahedronGeometry(1.2, 1);
    }
    oldGeo.dispose();
  }, [shape]);

  // Initialize Three.js WebGL stage (guarded against WebGL/anti-fingerprint browser extensions)
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let geometry: THREE.BufferGeometry | null = null;
    let material: THREE.ShaderMaterial | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let rafId = 0;
    let onDown: ((e: PointerEvent) => void) | null = null;
    let onMove: ((e: PointerEvent) => void) | null = null;
    let onUp: (() => void) | null = null;
    let disposed = false;

    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      if (renderer && onDown) {
        renderer.domElement.removeEventListener("pointerdown", onDown);
      }
      if (onMove) window.removeEventListener("pointermove", onMove);
      if (onUp) window.removeEventListener("pointerup", onUp);
      if (meshRef.current) {
        meshRef.current.geometry.dispose();
      } else if (geometry) {
        geometry.dispose();
      }
      material?.dispose();
      renderer?.dispose();
      meshRef.current = null;
      uniformsRef.current = null;
    };

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      const width = host.clientWidth || 440;
      const height = host.clientHeight || 280;
      renderer.setSize(width, height);
      host.innerHTML = "";
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(0, 0.08, 4.05);

      const uniforms = {
        uTime: { value: 0 },
        uMode: { value: presetIdx },
        uP1: { value: values.p1 },
        uP2: { value: values.p2 },
        uP3: { value: values.p3 },
        uReveal: { value: 0 },
        uResolution: { value: new THREE.Vector2(width * dpr, height * dpr) },
      };
      uniformsRef.current = uniforms;

      geometry = new THREE.IcosahedronGeometry(1.2, 6);
      material = new THREE.ShaderMaterial({
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        uniforms,
      });

      const mesh = new THREE.Mesh(geometry, material);
      scene.add(mesh);
      meshRef.current = mesh;

      let isDragging = false;
      let prevX = 0;
      let prevY = 0;
      let rotY = 0.45;
      let rotX = 0.22;
      let velX = 0;
      let velY = 0;

      onDown = (e: PointerEvent) => {
        isDragging = true;
        prevX = e.clientX;
        prevY = e.clientY;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      };
      onMove = (e: PointerEvent) => {
        if (!isDragging) return;
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        velY = dx * 0.008;
        velX = dy * 0.008;
        rotY += velY;
        rotX = Math.max(-1.2, Math.min(1.2, rotX + velX));
      };
      onUp = () => {
        isDragging = false;
      };

      renderer.domElement.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);

      const activeRenderer = renderer;
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver((entries) => {
          if (disposed) return;
          for (const entry of entries) {
            const w = Math.max(entry.contentRect.width, 100);
            const h = Math.max(entry.contentRect.height, 100);
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            activeRenderer.setSize(w, h);
            uniforms.uResolution.value.set(w * dpr, h * dpr);
          }
        });
        resizeObserver.observe(host);
      }

      const clock = new THREE.Clock();
      const animate = () => {
        if (disposed) return;
        try {
          rafId = requestAnimationFrame(animate);
          const dt = Math.min(clock.getDelta(), 0.05);
          uniforms.uTime.value += dt;

          // Smooth unhurried sweep reveal animation (~2.1s)
          const target = targetRevealRef.current;
          if (target > currentRevealRef.current) {
            currentRevealRef.current = Math.min(1, currentRevealRef.current + dt * 0.48);
          } else {
            currentRevealRef.current = target;
          }
          uniforms.uReveal.value = currentRevealRef.current;

          if (!isDragging) {
            rotY += dt * 0.36 + velY * 0.92;
            rotX = Math.max(-1.2, Math.min(1.2, rotX + velX * 0.92));
            velX *= 0.9;
            velY *= 0.9;
          }
          mesh.rotation.y = rotY;
          mesh.rotation.x = rotX;
          activeRenderer.render(scene, camera);
        } catch {
          cleanup();
          setWebglFailed(true);
        }
      };
      animate();
    } catch {
      cleanup();
      setWebglFailed(true);
      return;
    }

    return cleanup;
  }, []);

  const displayedPrompt = useMemo(
    () => Array.from(fullPrompt).slice(0, typedLen).join(""),
    [fullPrompt, typedLen]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(preset.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const showVirtualCursor = stage === "typing" || stage === "clicking";

  return (
    <div
      ref={rootRef}
      translate="no"
      className="notranslate rounded-3xl bg-[#161514] text-[#F4F4EF] border border-[#2C2A27] shadow-[0_20px_70px_rgba(26,26,26,0.16)] overflow-hidden"
    >
      {/* Top RGB signature hairline */}
      <div className="h-1 w-full flex">
        <div className="flex-1 bg-[#B94747]" />
        <div className="flex-1 bg-[#16a34a]" />
        <div className="flex-1 bg-[#4646b9]" />
      </div>

      {/* Compact Single-Row Preset Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-[#2A2825] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p, idx) => {
            const active = idx === presetIdx;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => selectPreset(idx)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 border ${
                  active
                    ? "bg-[#F4F4EF] text-[#1a1a1a] border-[#F4F4EF] shadow-sm"
                    : "bg-[#22201E] text-[#B8B5AC] border-[#33302C] hover:text-white hover:border-[#524E47]"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: p.accent }}
                />
                <span>{p.title[safeLang]}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={replayDemo}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-[#C7C4BA] hover:text-white bg-[#24221F] hover:bg-[#2F2C28] border border-[#35322D] transition-colors cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t.replay}</span>
        </button>
      </div>

      {/* Compact Split Stage: Fits comfortably in one desktop viewport */}
      <div className="grid lg:grid-cols-12">
        {/* LEFT PANE: Prompt Input + Virtual Cursor + Faded Auto-Scrolling HLSL */}
        <div className="lg:col-span-6 flex flex-col border-b lg:border-b-0 lg:border-r border-[#2A2825] bg-[#141312] min-w-0">
          {/* Interactive Prompt Input Box with Virtual Mouse Cursor */}
          <div className="p-4 border-b border-[#262421] bg-[#1A1917]">
            <div className="relative rounded-2xl bg-[#11100F] border border-[#33302B] px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-inner">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <Sparkles className="w-4 h-4 text-[#E5C07B] shrink-0" />
                <div className="text-sm text-[#F4F4EF] truncate font-sans leading-snug">
                  <span className={displayedPrompt ? undefined : "text-[#6E6B64]"}>
                    {displayedPrompt || t.promptPlaceholder}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`inline-block w-[2px] h-4 bg-[#E5C07B] ml-0.5 align-middle animate-pulse ${
                      stage === "typing" ? "" : "hidden"
                    }`}
                  />
                </div>
              </div>

              {/* Send Button */}
              <button
                type="button"
                onClick={jumpToGenerate}
                className={`relative shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium transition-all duration-150 cursor-pointer ${
                  cursorPressed
                    ? "scale-90 bg-[#E5C07B] text-[#161514] ring-4 ring-[#E5C07B]/35"
                    : stage === "generating"
                    ? "bg-[#2C2A26] text-[#E5C07B]"
                    : stage === "ready"
                    ? "bg-[#16a34a]/20 text-[#86EFAC] border border-[#16a34a]/40"
                    : "bg-[#F4F4EF] text-[#1a1a1a] hover:bg-white"
                }`}
              >
                {stage === "generating" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : stage === "ready" ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <ArrowUp className="w-3.5 h-3.5" />
                )}
                <span>{t.send}</span>
              </button>

              {/* Animated Virtual Mouse Cursor */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute z-20 transition-all duration-500 ease-out ${
                  showVirtualCursor ? "opacity-100" : "opacity-0"
                }`}
                style={{
                  right: stage === "clicking" ? "26px" : "128px",
                  top: stage === "clicking" ? "24px" : "36px",
                  transform: cursorPressed ? "scale(0.84)" : "scale(1)",
                }}
              >
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]"
                >
                  <path
                    d="M5 3L19 12.2L12.3 13.7L9.3 20L5 3Z"
                    fill="#FFFFFF"
                    stroke="#161514"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            {/* Clean Step Status Indicator */}
            <div className="mt-2.5 flex items-center justify-between text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-[#A7A39A]">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    stage === "ready"
                      ? "bg-[#16a34a]"
                      : stage === "generating"
                      ? "bg-[#E5C07B] animate-pulse"
                      : "bg-[#7F7C74]"
                  }`}
                />
                <span>
                  {stage === "typing"
                    ? t.stageTyping
                    : stage === "clicking"
                    ? t.stageSending
                    : stage === "generating"
                    ? t.stageGenerating
                    : t.stageReady}
                </span>
              </span>
              <span className="text-[#78756D]">{preset.fileName}</span>
            </div>
          </div>

          {/* Faded Continuous Auto-Scrolling HLSL Backdrop */}
          <div
            className="relative h-[245px] overflow-hidden bg-[#11100F] group"
            onMouseEnter={() => {
              codeHoverRef.current = true;
            }}
            onMouseLeave={() => {
              codeHoverRef.current = false;
            }}
          >
            {/* Soft Top & Bottom Vignette Fade Masks */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#11100F] to-transparent z-10" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#11100F] via-[#11100F]/85 to-transparent z-10" />

            {/* Subtle animated compile shimmer bar during generating */}
            {stage === "generating" && (
              <div
                className="absolute top-0 inset-x-0 h-[2px] z-20 animate-pulse"
                style={{
                  background: `linear-gradient(90deg, transparent, ${preset.accent}, #E5C07B, transparent)`,
                }}
              />
            )}

            {stage === "typing" || stage === "clicking" ? (
              <div className="w-full h-full flex items-center justify-center px-6 text-center">
                <p className="text-xs font-mono text-[#625F58]">{t.waitingCode}</p>
              </div>
            ) : (
              <div
                ref={codeTrackRef}
                className={`will-change-transform transition-opacity duration-700 ${
                  stage === "generating"
                    ? "opacity-55"
                    : "opacity-40 group-hover:opacity-90"
                }`}
              >
                <div ref={codeBlockRef} className="px-4 pt-4 pb-6">
                  <pre className="font-mono text-[11.5px] leading-[1.6] text-[#C8C5BC] m-0 select-text">
                    {codeLines.map((line, i) => (
                      <div key={`a-${i}`} className="flex">
                        <span className="w-6 shrink-0 select-none text-right pr-2.5 text-[#4B4842] text-[10px]">
                          {i + 1}
                        </span>
                        <span className="whitespace-pre">{highlightHlslLine(line)}</span>
                      </div>
                    ))}
                  </pre>
                </div>
                <div aria-hidden="true" className="px-4 pt-4 pb-6">
                  <pre className="font-mono text-[11.5px] leading-[1.6] text-[#C8C5BC] m-0 select-none">
                    {codeLines.map((line, i) => (
                      <div key={`b-${i}`} className="flex">
                        <span className="w-6 shrink-0 select-none text-right pr-2.5 text-[#4B4842] text-[10px]">
                          {i + 1}
                        </span>
                        <span className="whitespace-pre">{highlightHlslLine(line)}</span>
                      </div>
                    ))}
                  </pre>
                </div>
              </div>
            )}

            {/* Subtle Bottom Overlay Hint & Copy Action */}
            <div className="absolute bottom-2.5 inset-x-4 z-20 flex items-center justify-between text-[11px]">
              <span className="text-[#8E8A82]">
                {stage === "generating"
                  ? t.writingCode
                  : stage === "ready"
                  ? t.readyCode
                  : "\u00A0"}
              </span>
              {stage === "ready" && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#22201D]/90 hover:bg-[#2F2C28] text-[#D6D3CA] border border-[#35322D] transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3 text-[#86EFAC]" />
                        <span className="text-[#86EFAC]">{t.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>{t.copy}</span>
                      </>
                    )}
                  </button>
                  <a
                    href={`/${safeLang}/ai-native/${preset.docSlug}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#22201D]/90 hover:bg-[#2F2C28] text-[#E5C07B] border border-[#35322D] transition-colors"
                  >
                    <span>{t.openDocs}</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT PANE: Real-Time 3D Stylized Canvas + Compact Simple Parameters */}
        <div className="lg:col-span-6 flex flex-col bg-[#1A1917]">
          {/* 3D Canvas Stage */}
          <div className="relative h-[250px] sm:h-[265px] w-full bg-[radial-gradient(circle_at_50%_42%,#2B2925_0%,#141312_80%)] overflow-hidden">
            {webglFailed ? (
              <div className="w-full h-full flex items-center justify-center">
                <div
                  className="w-28 h-28 rounded-full shadow-2xl"
                  style={{
                    background: `radial-gradient(circle at 32% 30%, #F4F4EF 0%, ${preset.accent} 50%, #161514 100%)`,
                  }}
                />
              </div>
            ) : (
              <div
                ref={canvasHostRef}
                className="w-full h-full cursor-grab active:cursor-grabbing"
              />
            )}

            {/* Top Floating Bar: Material Badge + Geometry Switcher */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <span className="px-2.5 py-1 rounded-full bg-[#121110]/80 backdrop-blur border border-white/10 text-[11px] font-mono text-[#E0DDD5] inline-flex items-center gap-1.5">
                {stage === "ready" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#86EFAC]" />
                ) : (
                  <span
                    className="w-2 h-2 rounded-full animate-pulse"
                    style={{ backgroundColor: preset.accent }}
                  />
                )}
                <span>{preset.materialLabel[safeLang]}</span>
              </span>

              <div className="flex items-center gap-0.5 bg-[#121110]/85 backdrop-blur p-0.5 rounded-full border border-white/10">
                {(
                  [
                    ["sphere", t.shapeSphere],
                    ["knot", t.shapeKnot],
                    ["gem", t.shapeGem],
                  ] as [MeshShape, string][]
                ).map(([s, label]) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setShape(s)}
                    className={`px-2 py-0.5 rounded-full text-[11px] transition-colors cursor-pointer ${
                      shape === s
                        ? "bg-[#F4F4EF] text-[#1a1a1a] font-medium"
                        : "text-[#9B978E] hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <span className="pointer-events-none absolute bottom-2.5 right-3 text-[11px] text-[#8E8A82]">
              {t.dragHint}
            </span>
          </div>

          {/* Simple Parameters Strip (Fades in cleanly once material is ready) */}
          <div className="px-4 py-3.5 border-t border-[#2A2825] min-h-[104px] flex flex-col justify-center">
            {stage !== "ready" ? (
              <div className="flex items-center justify-center gap-2 text-xs text-[#8E8A82]">
                {stage === "generating" && (
                  <Loader2 className="w-3.5 h-3.5 text-[#E5C07B] animate-spin" />
                )}
                <span>{t.paramsWaiting}</span>
              </div>
            ) : (
              <div className="ers-params-reveal">
                <div className="flex items-center gap-1.5 text-[11px] text-[#B8B5AC] mb-2.5">
                  <Sliders className="w-3.5 h-3.5 text-[#E5C07B]" />
                  <span>{t.paramsReady}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {preset.params.map((p) => {
                    const val = values[p.key];
                    return (
                      <div
                        key={p.key}
                        className="px-2.5 py-2 rounded-xl bg-[#131211] border border-[#2A2825]"
                      >
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-[#E6E3DB] font-medium truncate">
                            {p.label[safeLang]}
                          </span>
                          <span className="font-mono text-[11px] text-[#E5C07B] ml-1">
                            {val.toFixed(p.step >= 1 ? 0 : 2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={p.min}
                          max={p.max}
                          step={p.step}
                          value={val}
                          onChange={(e) => {
                            const num = parseFloat(e.target.value);
                            setValues((prev) => ({ ...prev, [p.key]: num }));
                          }}
                          className="ers-slider w-full"
                          style={
                            {
                              "--slider-accent": preset.accent,
                            } as React.CSSProperties
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface WorkshopErrorBoundaryProps {
  lang: LangCode;
  children: React.ReactNode;
}

interface WorkshopErrorBoundaryState {
  hasError: boolean;
  retryKey: number;
}

class WorkshopErrorBoundary extends React.Component<
  WorkshopErrorBoundaryProps,
  WorkshopErrorBoundaryState
> {
  constructor(props: WorkshopErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, retryKey: 0 };
  }

  static getDerivedStateFromError(): Partial<WorkshopErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("[AiShaderWorkshop] Recovered from runtime error:", error);
  }

  render() {
    if (this.state.hasError) {
      const preset = PRESETS[0];
      const t = UI_TEXT[this.props.lang];
      return (
        <div
          translate="no"
          className="notranslate rounded-3xl bg-[#161514] text-[#F4F4EF] border border-[#2C2A27] shadow-[0_20px_70px_rgba(26,26,26,0.16)] overflow-hidden"
        >
          <div className="h-1 w-full flex">
            <div className="flex-1 bg-[#B94747]" />
            <div className="flex-1 bg-[#16a34a]" />
            <div className="flex-1 bg-[#4646b9]" />
          </div>
          <div className="p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center sm:text-left">
              <div className="text-xs font-mono text-[#E5C07B]">{preset.fileName}</div>
              <p className="text-sm text-[#D6D3CA]">{preset.prompt[this.props.lang]}</p>
              <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    this.setState((s) => ({ hasError: false, retryKey: s.retryKey + 1 }))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#F4F4EF] text-[#1a1a1a] hover:bg-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.replay}</span>
                </button>
                <a
                  href={`/${this.props.lang}/ai-native/${preset.docSlug}`}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs bg-[#24221F] hover:bg-[#2F2C28] text-[#E5C07B] border border-[#35322D] transition-colors"
                >
                  <span>{t.openDocs}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <div
              className="w-24 h-24 rounded-full shrink-0 shadow-2xl"
              style={{
                background: `radial-gradient(circle at 32% 30%, #F4F4EF 0%, ${preset.accent} 50%, #161514 100%)`,
              }}
            />
          </div>
        </div>
      );
    }

    return <React.Fragment key={this.state.retryKey}>{this.props.children}</React.Fragment>;
  }
}

export default function AiShaderWorkshop({ lang = "en" }: { lang?: string }) {
  const safeLang: LangCode =
    lang === "zh-cn" || lang === "fr" || lang === "en" ? lang : "en";
  return (
    <WorkshopErrorBoundary lang={safeLang}>
      <AiShaderWorkshopInner lang={safeLang} />
    </WorkshopErrorBoundary>
  );
}
