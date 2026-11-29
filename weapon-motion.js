import reviewed from './premium-actions.json' with {type:'json'};
export function premiumMotion(skin,name){
  const take=reviewed[skin?.id]?.[name];
  return take && skin.motionOn!==false && skin.level>=take.level ? take : undefined;
}
import actions from './motion-index.json' with { type: 'json' };
import teamActions from './team-motion.json' with {type:'json'};
export function teamMotion(skin,name){
  const take=teamActions[skin?.id]?.[name];
  return take && skin.level>=take.level ? take : undefined;
}

export function motionAction(skin, name) {
  const action = actions[skin?.id]?.[name];
  return action && skin.level >= action.level ? action : (teamMotion(skin,name) ?? premiumMotion(skin,name));
}

export function sampleMotion(action, ratio) {
  if (!action?.path?.length) return;
  const last = action.path.length - 1;
  const frame = Math.min(1, Math.max(0, ratio)) * last;
  const i = Math.floor(frame),
    left = action.path[i],
    right = action.path[Math.min(i + 1, last)];
  return left.map((v, j) => v + (right[j] - v) * (frame - i));
}
