import { PackageOpen } from 'lucide-react'
import { Component } from '@shared/game/core'
import { usePlayMode } from '../state/playModeStore'
import { registerVerbRunner } from './registry'

registerVerbRunner('open', Component, {
  icon: PackageOpen,
  run: ({ mapId, object }, _comp, verb) =>
    usePlayMode.getState().openLootModal({ sourceKind: 'object', mapId, objectId: object.id, title: verb.subject || object.name })
})
