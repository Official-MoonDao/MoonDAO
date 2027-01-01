/** What each game is, for its start card and for the page while the game loads. */
export type GameIntro = {
  title: string
  intro: string
  /** On the start button until the scene is ready. */
  loading: string
}

export const STARSHIP_CATCH: GameIntro = {
  title: 'Starship Catch',
  intro:
    'A Starship is falling toward its launch tower. Brake, clear the top of the tower and let it down between the arms. New weather every day.',
  loading: 'Loading the launch site…',
}

export const TOUCHDOWN: GameIntro = {
  title: 'Touchdown',
  intro:
    'Brake from orbit and set your lander down soft, upright and on target at Moon Base Zero. New landing site every day.',
  loading: 'Building the Moon…',
}

export const LUNAR_ROVER: GameIntro = {
  title: 'Lunar Rover: First Tracks',
  intro:
    'Drive a rover off its lander and across the Moon. Every command arrives late, so you steer where the rover was. New landing site every day.',
  loading: 'Unpacking the rover…',
}
