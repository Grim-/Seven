import { Component, registerComponent, type GameEntity } from '../../core'

/** A zone or region: what zone pieces go on. It holds pieces; it is never one. */
export class Zone extends Component {
  static readonly type: string = 'zone'
  static readonly LABEL: string = 'Zone'
  static readonly DESCRIPTION: string = 'A zone or region, holding the rules for its area.'
  static readonly PARAMS = {}

  canApply(_host: Component | GameEntity): true | string {
    return 'a zone holds pieces; it is not one'
  }

  takesPiece(piece: Component): boolean {
    return piece instanceof ZonePiece
  }
}

/** A rule for a zone or region's area. It goes on zones and regions only. */
export abstract class ZonePiece extends Component {
  canApply(host: Component | GameEntity): true | string {
    return host instanceof Zone ? true : 'only for zones and regions'
  }
}

registerComponent(Zone)
