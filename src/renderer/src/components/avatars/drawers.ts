import type { ComponentType } from 'react'
import type { Avatar } from '@shared/avatars'
import type { BaseAvatar } from './BaseAvatar'
import type { SignalSource } from './signals'

export type AvatarMaker = new (avatar: Avatar, source: SignalSource) => BaseAvatar

export type AvatarElement = ComponentType<{ avatar: Avatar; source: SignalSource }>

const makers = new Map<string, AvatarMaker>()
const elements = new Map<string, AvatarElement>()

export function registerAvatarDrawer(renderer: string, maker: AvatarMaker): void {
  makers.set(renderer, maker)
}

export function avatarDrawer(renderer: string): AvatarMaker | null {
  return makers.get(renderer) ?? null
}

export function registerAvatarElement(renderer: string, element: AvatarElement): void {
  elements.set(renderer, element)
}

export function avatarElement(renderer: string): AvatarElement | null {
  return elements.get(renderer) ?? null
}
