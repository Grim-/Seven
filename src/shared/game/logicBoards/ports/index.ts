// Every file in defs/ registers one Logic Board port type; its picker, if it has one, is the file of
// the same name in the window's nodeGraph/portEditors/logic/defs/.
import.meta.glob('./defs/*.ts', { eager: true })
import './gameDefs'

export { gameDefWidget } from './gameDefs'
export { refValue, registerRefType } from './refType'
