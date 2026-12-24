// The waits below prove that something does not happen, so there is nothing to wait for.

/* eslint-disable cypress/no-unnecessary-waiting */
import { useState } from 'react'
import { SWRConfig } from 'swr'
import PhotoStudio, { type PhotoStudioProps } from '@/components/onboarding/PhotoStudio'
import 'styles/globals.css'

const PORTRAIT_API = '/api/image-gen/portrait'
const FALLBACK = '/assets/citizen-default.webp'

type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void

const fill =
  (color: string): Draw =>
  (context, width, height) => {
    context.fillStyle = color
    context.fillRect(0, 0, width, height)
  }

function drawPhoto(width: number, height: number, draw: Draw, type = 'image/jpeg') {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d')!, width, height)
  return cy
    .wrap(null, { log: false })
    .then(
      () =>
        new Cypress.Promise<Uint8Array>((resolve) =>
          canvas.toBlob(async (blob) => resolve(new Uint8Array(await blob!.arrayBuffer())), type)
        )
    )
}

/** Marks a JPEG as "rotate 90° clockwise to view", the way phones store portrait photos. */
function withRotatedOrientation(jpeg: Uint8Array) {
  const exif = [
    0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00,
    0x00, 0x08, 0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00,
  ]
  return new Uint8Array([...jpeg.slice(0, 2), ...exif, ...jpeg.slice(2)])
}

function pickPhoto(bytes: Uint8Array, fileName = 'me.jpg', mimeType = 'image/jpeg') {
  cy.get('[data-testid="photo-input"]').selectFile(
    { contents: Cypress.Buffer.from(bytes), fileName, mimeType },
    { force: true }
  )
}

function pickColor(color: string, width = 600, height = 900) {
  drawPhoto(width, height, fill(color)).then((bytes) => pickPhoto(bytes))
}

async function readPixels(file: File, points: Array<[number, number]>) {
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const context = canvas.getContext('2d')!
  context.drawImage(bitmap, 0, 0)
  return {
    width: bitmap.width,
    height: bitmap.height,
    colors: points.map(([x, y]) => {
      const [r, g, b] = Array.from(
        context.getImageData(x * bitmap.width, y * bitmap.height, 1, 1).data
      )
      return r > 200 && g > 200 && b > 200 ? 'white' : r > 150 ? 'red' : b > 150 ? 'blue' : 'other'
    }),
  }
}

let photos: Array<File | undefined>
const latest = () => photos[photos.length - 1]

function Harness(props: Partial<PhotoStudioProps>) {
  const [photo, setPhoto] = useState<File | undefined>(props.photo)
  return (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <div className="min-h-screen bg-dark-cool p-6">
        <button onClick={() => setPhoto(undefined)}>Reset from outside</button>
        <input aria-label="Name" />
        <PhotoStudio
          fallbackUrl={FALLBACK}
          {...props}
          photo={photo}
          onPhotoChange={(next) => {
            photos.push(next)
            setPhoto(next)
          }}
        />
      </div>
    </SWRConfig>
  )
}

const button = (name: string | RegExp) => cy.contains('button', name)
const frame = () => cy.get('[data-testid="photo-frame"]')

describe('<PhotoStudio />', () => {
  beforeEach(() => {
    photos = []
    cy.viewport(500, 800)
    cy.intercept('GET', PORTRAIT_API, { available: true }).as('availability')
    cy.intercept('POST', PORTRAIT_API, {
      delay: 1200,
      fixture: 'images/Original.png,null',
      headers: { 'content-type': 'image/png' },
    }).as('portrait')
  })

  it('invites a photo, then crops it to a square JPEG with no extra step', () => {
    cy.mount(<Harness />)
    frame().should('have.attr', 'aria-label', 'Add photo').and('contain.text', 'Add photo')
    cy.get('[data-testid="photo-controls"]').should('not.exist')

    pickColor('red', 1600, 2400)
    cy.wrap(null).should(() => expect(photos).to.have.length(1))
    cy.then(() => readPixels(latest()!, [[0.5, 0.5]])).then((result) => {
      expect(latest()!.type).to.equal('image/jpeg')
      expect(result).to.deep.include({ width: 1024, height: 1024 })
      expect(result.colors).to.deep.equal(['red'])
    })
    frame().should('have.attr', 'aria-label', 'Change photo')
    frame().find('img[src^="blob:"]').should('have.css', 'opacity', '1')
    button('Make me an astronaut').should('be.visible')
    button('Adjust').should('be.visible')
  })

  it('crops above the middle, keeps EXIF rotation, and puts transparency on white', () => {
    cy.mount(<Harness />)

    drawPhoto(200, 1000, (context) => {
      fill('blue')(context, 200, 1000)
      context.fillStyle = 'red'
      context.fillRect(0, 280, 200, 200)
    }).then((bytes) => pickPhoto(bytes))
    cy.wrap(null).should(() => expect(photos).to.have.length(1))
    cy.then(() =>
      readPixels(latest()!, [
        [0.5, 0.05],
        [0.5, 0.95],
      ])
    ).then(({ colors }) => expect(colors).to.deep.equal(['red', 'red']))

    // Stored on its side: the left half of the pixels is the top of the photo.
    drawPhoto(400, 400, (context) => {
      fill('blue')(context, 400, 400)
      context.fillStyle = 'red'
      context.fillRect(0, 0, 200, 400)
    }).then((bytes) => pickPhoto(withRotatedOrientation(bytes)))
    cy.wrap(null).should(() => expect(photos).to.have.length(2))
    cy.then(() =>
      readPixels(latest()!, [
        [0.2, 0.2],
        [0.8, 0.2],
        [0.2, 0.8],
        [0.8, 0.8],
      ])
    ).then(({ colors }) => expect(colors).to.deep.equal(['red', 'red', 'blue', 'blue']))

    drawPhoto(300, 300, () => {}, 'image/png').then((bytes) =>
      pickPhoto(bytes, 'clear.png', 'image/png')
    )
    cy.wrap(null).should(() => expect(photos).to.have.length(3))
    cy.then(() => readPixels(latest()!, [[0.5, 0.5]])).then(({ colors }) =>
      expect(colors).to.deep.equal(['white'])
    )
  })

  it('explains a file it cannot open and keeps the previous photo', () => {
    cy.mount(<Harness />)
    pickPhoto(new Uint8Array([1, 2, 3, 4]), 'broken.heic', 'image/heic')
    cy.contains('p', 'We could not open that file').should('be.visible')
    cy.then(() => expect(photos).to.have.length(0))
    frame().should('have.attr', 'aria-label', 'Add photo')

    pickColor('red')
    button('Make me an astronaut').should('be.visible')
    cy.contains('We could not open that file').should('not.exist')
    pickPhoto(new Uint8Array([1, 2, 3, 4]))
    cy.contains('p', 'We could not open that file').should('be.visible')
    frame().should('have.attr', 'aria-label', 'Change photo')
    cy.then(() => expect(photos).to.have.length(1))
  })

  it('makes a portrait without blocking, then switches between the two', () => {
    const onGeneratingChange = cy.stub().as('generating')
    cy.mount(<Harness onGeneratingChange={onGeneratingChange} />)
    pickColor('red')
    button('Make me an astronaut').focus()
    button('Make me an astronaut').click()

    cy.get('[data-testid="photo-shimmer"]').should('exist')
    cy.contains('p', 'About 10 seconds. You can keep going.').should('be.visible')
    button('Cancel').should('be.visible').and('have.focus')
    cy.get('@generating').should('have.been.calledOnceWith', true)
    cy.get('[aria-label="Name"]').type('Buzz')
    cy.get('[aria-label="Name"]').should('have.value', 'Buzz')

    cy.wait('@portrait').then(({ request }) => {
      expect(request.headers['content-type']).to.equal('image/jpeg')
      expect(new Uint8Array(request.body as ArrayBuffer)[0]).to.equal(0xff)
    })
    button('Astronaut').should('have.attr', 'aria-pressed', 'true')
    cy.get('[data-testid="photo-shimmer"]').should('not.exist')
    cy.get('[role="status"]').should('have.text', 'Your astronaut portrait is ready.')
    cy.get('@generating').should('have.been.calledWith', false)
    cy.then(() => {
      expect(photos).to.have.length(2)
      expect(latest()!.name).to.equal('astronaut-portrait.jpg')
      expect(latest()!.type).to.equal('image/jpeg')
    })
    button('Try again').should('be.visible')
    button('Adjust').should('be.visible')

    button(/^Photo$/).click()
    cy.then(() => expect(latest()).to.equal(photos[0]))
    button('Adjust').should('be.visible')
    button('Astronaut').click()
    cy.then(() => expect(latest()).to.equal(photos[1]))

    button('Adjust').click()
    cy.get('[data-testid="crop-area"]').focus()
    cy.get('[data-testid="crop-area"]').type('--')
    button('Done').click()
    button(/^Photo$/).should('have.attr', 'aria-pressed', 'true')
    cy.then(() => expect(latest()!.name).to.equal('photo.jpg'))
    button('Astronaut').click()
    cy.then(() => expect(latest()).to.equal(photos[1]))
  })

  it('drops a portrait that belongs to a photo the user has replaced', () => {
    cy.mount(<Harness />)
    pickColor('red')
    button('Make me an astronaut').click()
    cy.get('[data-testid="photo-shimmer"]').should('exist')
    pickColor('blue')
    button('Make me an astronaut').should('be.visible')
    cy.wait(1800)
    button('Astronaut').should('not.exist')
    cy.then(() => {
      expect(photos.map((file) => file?.name)).to.deep.equal(['photo.jpg', 'photo.jpg'])
      return readPixels(latest()!, [[0.5, 0.5]])
    }).then(({ colors }) => expect(colors).to.deep.equal(['blue']))
  })

  it('cancels, but not from a double tap', () => {
    cy.mount(<Harness />)
    pickColor('red')
    button('Make me an astronaut').dblclick()
    button('Cancel').should('be.visible')
    cy.wait(700)
    button('Cancel').click()
    button('Make me an astronaut').should('be.visible')
    cy.wait(1200)
    cy.then(() => expect(photos).to.have.length(1))
  })

  it('stays quiet and friendly when a portrait fails, then recovers', () => {
    cy.intercept('POST', PORTRAIT_API, { statusCode: 502, body: { error: 'failed' } })
    cy.mount(<Harness />)
    pickColor('red')
    button('Make me an astronaut').click()
    cy.contains('p', 'Your photo is unchanged.').should('be.visible')
    cy.then(() => expect(photos).to.have.length(1))

    cy.intercept('POST', PORTRAIT_API, { statusCode: 401, body: '"Unauthorized"' })
    button('Try again').click()
    cy.contains('p', 'Sign in to make your portrait.').should('be.visible')

    cy.intercept('POST', PORTRAIT_API, { statusCode: 429, body: {} })
    button('Try again').click()
    cy.contains('p', 'Try again later.').should('be.visible')

    cy.intercept('POST', PORTRAIT_API, {
      fixture: 'images/Original.png,null',
      headers: { 'content-type': 'image/png' },
    })
    button('Try again').click()
    button('Astronaut').should('have.attr', 'aria-pressed', 'true')
    cy.contains('Your photo is unchanged.').should('not.exist')
  })

  it('shows no portrait control when portraits are unavailable or not allowed', () => {
    cy.intercept('GET', PORTRAIT_API, { available: false }).as('unavailable')
    cy.mount(<Harness />)
    cy.wait('@unavailable')
    pickColor('red')
    button('Adjust').should('be.visible')
    button('Make me an astronaut').should('not.exist')

    cy.mount(<Harness key="off" allowPortrait={false} />)
    pickColor('red')
    button('Adjust').should('be.visible')
    button('Make me an astronaut').should('not.exist')
    cy.get('@availability.all').should('have.length', 0)
  })

  it('adjusts the crop by touch and by keyboard in its own dialog', () => {
    cy.mount(<Harness />)
    drawPhoto(400, 800, (context) => {
      fill('blue')(context, 400, 800)
      context.fillStyle = 'red'
      context.fillRect(0, 400, 400, 400)
    }).then((bytes) => pickPhoto(bytes))
    button('Adjust').click()
    cy.get('[role="dialog"]').should('have.focus')
    cy.get('[data-testid="crop-area"]').should('have.css', 'touch-action', 'none')

    cy.get('[data-testid="crop-area"]').then(($crop) => {
      const box = $crop[0].getBoundingClientRect()
      const x = box.left + box.width / 2
      const y = box.top + box.height / 2
      const touch = {
        pointerId: 7,
        pointerType: 'touch',
        force: true,
        eventConstructor: 'PointerEvent',
      }
      cy.wrap($crop).trigger('pointerdown', { ...touch, clientX: x, clientY: y })
      cy.wrap($crop).trigger('pointermove', { ...touch, clientX: x, clientY: y + 900 })
      cy.wrap($crop).trigger('pointerup', { ...touch, clientX: x, clientY: y + 900 })
      cy.wrap($crop).trigger('pointermove', { ...touch, clientX: x, clientY: y - 900 })
    })
    button('Done').click()
    cy.get('[role="dialog"]').should('not.exist')
    button('Adjust').should('have.focus')
    cy.wrap(null).should(() => expect(photos).to.have.length(2))
    cy.then(() =>
      readPixels(latest()!, [
        [0.5, 0.05],
        [0.5, 0.95],
      ])
    ).then(({ width, colors }) => {
      expect(width).to.equal(400)
      expect(colors).to.deep.equal(['red', 'red'])
    })

    button('Adjust').click()
    cy.get('.resize-handle[data-handle="nw"]').then(($handle) => {
      const { left, top } = $handle[0].getBoundingClientRect()
      const touch = {
        pointerId: 8,
        pointerType: 'touch',
        force: true,
        eventConstructor: 'PointerEvent',
      }
      cy.wrap($handle).trigger('pointerdown', { ...touch, clientX: left + 22, clientY: top + 22 })
      cy.wrap($handle).trigger('pointermove', { ...touch, clientX: left + 82, clientY: top + 82 })
      cy.wrap($handle).trigger('pointerup', { ...touch, clientX: left + 82, clientY: top + 82 })
    })
    cy.get('[data-testid="crop-area"]')
      .should(($crop) => expect($crop[0].getBoundingClientRect().width).to.be.closeTo(140, 2))
      .then(($crop) => {
        const width = $crop[0].getBoundingClientRect().width
        cy.wrap($crop).focus()
        cy.wrap($crop).type('---')
        cy.wrap($crop).should(($next) =>
          expect($next[0].getBoundingClientRect().width).to.be.lessThan(width)
        )
      })
    button('Done').click()
    cy.wrap(null).should(() => expect(photos).to.have.length(3))
    cy.then(() => readPixels(latest()!, [])).then(({ width }) => expect(width).to.be.lessThan(320))
  })

  it('leaves the photo alone on Escape, and can remove it', () => {
    cy.mount(<Harness />)
    pickColor('red')
    button('Adjust').click()
    cy.get('[data-testid="crop-area"]').focus()
    cy.get('[data-testid="crop-area"]').type('{downArrow}{esc}')
    cy.get('[role="dialog"]').should('not.exist')
    cy.then(() => expect(photos).to.have.length(1))

    button('Adjust').click()
    button('Remove photo').click()
    cy.then(() => expect(photos).to.deep.equal([photos[0], undefined]))
    frame().should('have.attr', 'aria-label', 'Add photo').and('have.focus')
  })

  it('takes a dropped or pasted photo, but not one pasted with text into a field', () => {
    cy.mount(<Harness />)
    drawPhoto(300, 300, fill('red')).then((bytes) => {
      const contents = Cypress.Buffer.from(bytes)
      frame().selectFile(
        { contents, fileName: 'drop.jpg', mimeType: 'image/jpeg' },
        { action: 'drag-drop' }
      )
      cy.wrap(null).should(() => expect(photos).to.have.length(1))

      const paste = (target: Element, text?: string) => {
        const clipboardData = new DataTransfer()
        clipboardData.items.add(new File([contents], 'paste.jpg', { type: 'image/jpeg' }))
        if (text) clipboardData.setData('text/plain', text)
        target.dispatchEvent(
          new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
        )
      }
      cy.get('[aria-label="Name"]').then(($input) => paste($input[0], 'Buzz'))
      cy.wait(300)
      cy.then(() => expect(photos).to.have.length(1))
      cy.document().then((doc) => paste(doc.body))
      cy.wrap(null).should(() => expect(photos).to.have.length(2))
    })
  })

  it('follows its parent: resets from outside and restores a finished portrait', () => {
    cy.mount(<Harness />)
    pickColor('red')
    button('Make me an astronaut').click()
    button('Reset from outside').click()
    frame().should('have.attr', 'aria-label', 'Add photo')
    cy.wait(1800)
    cy.then(() => expect(photos).to.have.length(1))

    drawPhoto(300, 300, fill('red')).then((bytes) => {
      const saved = new File([bytes], 'astronaut-portrait.jpg', { type: 'image/jpeg' })
      cy.mount(<Harness key="saved" photo={saved} />)
      frame().should('have.attr', 'aria-label', 'Change photo')
      cy.get('[data-testid="photo-controls"]').should('not.exist')
    })
  })

  it('hands its two parts to a render prop and fits a 120px frame', () => {
    cy.mount(
      <Harness size="card">
        {({ frame: photoFrame, controls }) => (
          <>
            <div data-testid="card" className="w-[120px]">
              {photoFrame}
            </div>
            <div data-testid="below">{controls}</div>
          </>
        )}
      </Harness>
    )
    cy.get('[data-testid="below"]').should('be.empty')
    frame().should(($frame) => {
      const box = $frame[0].getBoundingClientRect()
      expect([box.width, box.height]).to.deep.equal([120, 120])
      expect($frame[0].scrollWidth).to.be.at.most(120)
    })
    pickColor('red')
    cy.get('[data-testid="below"]').contains('button', 'Make me an astronaut').should('be.visible')
    cy.get('[data-testid="card"]').contains('Adjust').should('not.exist')
    cy.get('[data-testid="below"] button').each(($button) =>
      expect($button[0].getBoundingClientRect().height).to.be.at.least(44)
    )
  })
})
