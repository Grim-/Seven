import { clearMapGenOwner, mapGenSdk } from '@shared/extensions/mapGen/sdk'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register({ id: 'mapGen', offer: mapGenSdk, clear: clearMapGenOwner }, 'builtin')
