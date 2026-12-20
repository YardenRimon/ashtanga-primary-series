import { NAMES } from './names.js?v=3.0.1';
import { STAGES, STAGE_MAP, AUTHORITATIVE_SOURCES } from './stages.js?v=3.0.1';
import { SURYA_FLOWS } from './surya-flows.js?v=3.0.1';
import { OPENING_AND_STANDING_POSES } from './poses-opening-standing.js?v=3.0.1';
import { SEATED_POSES } from './poses-seated.js?v=3.0.1';
import { FINISHING_POSES } from './poses-finishing.js?v=3.0.1';

const RAW_POSES = [...OPENING_AND_STANDING_POSES, ...SEATED_POSES, ...FINISHING_POSES];

const variationGroups = new Map();
for (const pose of RAW_POSES) {
  if (pose.variationGroup) {
    if (!variationGroups.has(pose.variationGroup)) {
      variationGroups.set(pose.variationGroup, []);
    }
    variationGroups.get(pose.variationGroup).push(pose.id);
  }
}

export const POSES = RAW_POSES.map((pose, index) => {
  const numStr = String(index + 1).padStart(2, '0');
  const imageSrc = `assets/poses/${String(pose.imageNumber).padStart(2, '0')}-${pose.id}.jpg`;
  const prevPose = index > 0 ? RAW_POSES[index - 1] : null;
  const nextPose = index < RAW_POSES.length - 1 ? RAW_POSES[index + 1] : null;

  return {
    ...pose,
    ...NAMES[pose.id],
    order: index + 1,
    index,
    orderLabel: numStr,
    stageInfo: STAGE_MAP[pose.stage],
    prevId: prevPose ? prevPose.id : null,
    prevName: prevPose ? prevPose.name : null,
    nextId: nextPose ? nextPose.id : null,
    nextName: nextPose ? nextPose.name : null,
    nextHebrew: nextPose ? nextPose.hebrewMeaning : null,
    siblings: pose.variationGroup ? variationGroups.get(pose.variationGroup) : [],
    image:
      typeof ASHTANGA_PREVIEW !== 'undefined' && ASHTANGA_PREVIEW ? ASHTANGA_IMAGES[imageSrc] : imageSrc,
    imageAlt: `${pose.name} — ${pose.englishName} (${pose.hebrewMeaning})`,
  };
});

export const POSE_BY_ID = Object.assign(
  Object.create(null),
  Object.fromEntries(POSES.map((p) => [p.id, p])),
);

export function getPosesByStage(stageId) {
  if (!stageId || stageId === 'all') return POSES;
  return POSES.filter((p) => p.stage === stageId);
}

export { STAGES, STAGE_MAP, AUTHORITATIVE_SOURCES, SURYA_FLOWS };
