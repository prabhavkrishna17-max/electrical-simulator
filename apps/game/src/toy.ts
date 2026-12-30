import type * as T from 'three';
import type { Card, Spot } from './layer';
import type { Room } from './labs';
import type { Photo } from './photo';
import type { Sparks } from './sparks';
import type { FxName } from './sound';

/** A point on the screen, in pixels. */
export interface Point {
  x: number;
  y: number;
}
export interface Finger extends Point {
  id: number;
  touch: boolean;
}
/** Something that can be pressed with a keyboard or a screen reader. */
export interface Mark {
  id: string;
  label: string;
  at: Point;
  press(): void;
}
/** What the stage lends to an experiment. */
export interface Kit {
  calm: boolean;
  photo: Photo;
  /** Everything the experiment draws; it is thrown away with it. */ group: T.Group;
  sparks: Sparks;
  haze(color: number, size: number): T.Sprite;
  /** A part of the photograph that hides what is behind it. */ hide(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
  ): T.Mesh;
  /** Shadows of live things fall on a plane at this height. */ shade(
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
  ): void;
  /** Board units to the photograph, and to the screen. */ onPhoto(x: number, y: number, z?: number): Spot;
  where(x: number, y: number, z?: number): Point;
  /** The point of the board under a point of the screen. */ point(px: number, py: number, z?: number): Point;
  /** Photograph to screen and back. */ screen(s: Spot): Point;
  spot(px: number, py: number): Spot;
  card(name: string, half?: [number, number], order?: number): Promise<Card>;
  /** A flash of light at a point of the board. */ blast(x: number, y: number, z: number, k: number): void;
  shake(k: number): void;
}
/** A small tag at a place on the screen: a number of watts, or a post with and without power. */
export interface Tag {
  text: string;
  at: Point;
  kind?: 'on' | 'off';
}
/** What an experiment tells the game. */
export interface Host {
  /** The player is at this step now. */ step(n: number): void;
  /** A line that is shown and spoken for a moment. */ note(text: string): void;
  slip(): void;
  /** Everything is found out. */ done(): void;
  /** The buttons or numbers on the screen have changed. */ refresh(): void;
  play(name: FxName): void;
  /** A sound that lasts as long as it is wanted. */ hum(name: 'bell' | 'motor' | 'magnet' | 'crank', k: number): void;
}
export interface Toy {
  room: Room;
  /** How much of the picture with power is seen. */ lit: number;
  load(): Promise<void>;
  /** One moment. True while something moves. */ tick(t: number, dt: number): boolean;
  down(f: Finger): boolean;
  move(f: Finger): void;
  up(f: Finger, gone: boolean): void;
  /** Where the helping hand goes, on the screen. */ hint(): { from: Point; to?: Point; round?: boolean } | null;
  marks(): Mark[];
  tags?(): Tag[];
  /** Its own buttons and numbers at the bottom of the screen, and what they do. */
  panel(): string;
  act(name: string): void;
}
