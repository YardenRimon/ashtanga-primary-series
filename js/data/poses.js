import { STAGES, STAGE_MAP, AUTHORITATIVE_SOURCES } from './stages.js';
import { OPENING_AND_STANDING_POSES } from './poses-opening-standing.js';
import { SEATED_POSES } from './poses-seated.js';
import { FINISHING_POSES } from './poses-finishing.js';
import { WIKIMEDIA_CREDITS } from './wikimedia-credits.js';

const RAW_POSES = [
  ...OPENING_AND_STANDING_POSES,
  ...SEATED_POSES,
  ...FINISHING_POSES,
];

// Build variation sibling lookup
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
  const numStr = String(pose.order).padStart(2, '0');
  const diagramSrc = `assets/poses/${numStr}-${pose.id}.svg`;
  const wiki = WIKIMEDIA_CREDITS[pose.id] || null;
  const primarySrc = wiki ? wiki.src : diagramSrc;
  const prevPose = index > 0 ? RAW_POSES[index - 1] : null;
  const nextPose = index < RAW_POSES.length - 1 ? RAW_POSES[index + 1] : null;

  return {
    ...pose,
    index,
    orderLabel: numStr,
    stageInfo: STAGE_MAP[pose.stage],
    prevId: prevPose ? prevPose.id : null,
    prevName: prevPose ? prevPose.hebrewName : null,
    nextId: nextPose ? nextPose.id : null,
    nextName: nextPose ? nextPose.hebrewName : null,
    nextSanskrit: nextPose ? nextPose.sanskritHe : null,
    siblings: pose.variationGroup ? variationGroups.get(pose.variationGroup) : [],
    media: {
      type: wiki ? 'wikimedia' : 'svg',
      src: primarySrc,
      diagramSrc,
      wiki,
      badgeText: wiki ? 'צילום CC' : 'איור אנטומי',
    },
  };
});

export const POSE_BY_ID = Object.fromEntries(POSES.map((p) => [p.id, p]));

export function getPosesByStage(stageId) {
  if (!stageId || stageId === 'all') return POSES;
  return POSES.filter((p) => p.stage === stageId);
}

export { STAGES, STAGE_MAP, AUTHORITATIVE_SOURCES, WIKIMEDIA_CREDITS };
