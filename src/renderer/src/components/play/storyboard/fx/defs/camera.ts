import { registerStageFx } from '../registry'

registerStageFx({
  id: 'slide_left',
  label: 'Slide Left',
  group: 'camera',
  description: 'The scene slides off to the left as the next one follows it in.',
  defaultMs: 380,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  away: { opacity: '0', transform: 'translateX(-8%)' }
})

registerStageFx({
  id: 'slide_right',
  label: 'Slide Right',
  group: 'camera',
  description: 'The scene slides off to the right — going back, or a reverse angle.',
  defaultMs: 380,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  away: { opacity: '0', transform: 'translateX(8%)' }
})

registerStageFx({
  id: 'rise',
  label: 'Rise',
  group: 'camera',
  description: 'Lifts away upward — title cards and chapter breaks.',
  defaultMs: 420,
  easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  away: { opacity: '0', transform: 'translateY(6%)' }
})

registerStageFx({
  id: 'push_in',
  label: 'Push In',
  group: 'camera',
  description: 'The camera presses into the scene as it goes.',
  defaultMs: 420,
  easing: 'ease-in-out',
  away: { opacity: '0', transform: 'scale(1.12)' }
})

registerStageFx({
  id: 'pull_back',
  label: 'Pull Back',
  group: 'camera',
  description: 'The camera drops away from the scene as it goes.',
  defaultMs: 420,
  easing: 'ease-in-out',
  away: { opacity: '0', transform: 'scale(0.9)' }
})

registerStageFx({
  id: 'iris',
  label: 'Iris',
  group: 'wipe',
  description: 'Closes to a point and opens again — old film, storybooks.',
  defaultMs: 620,
  easing: 'ease-in-out',
  away: { clipPath: 'circle(0% at 50% 50%)' }
})
