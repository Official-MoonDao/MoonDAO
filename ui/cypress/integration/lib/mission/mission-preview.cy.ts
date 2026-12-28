import { missionPreviewParagraphs } from '@/lib/mission/missionPreview'

describe('missionPreviewParagraphs', () => {
  it('splits HTML into plain paragraphs', () => {
    expect(
      missionPreviewParagraphs('<h2>Why</h2><p>Go <strong>far</strong>.</p><ul><li>One</li></ul>')
    ).to.deep.equal(['Why', 'Go far.', 'One'])
  })

  it('drops scripts and styles with their contents', () => {
    expect(
      missionPreviewParagraphs('<p>Hi</p><script>alert(1)</script><style>p{}</style>')
    ).to.deep.equal(['Hi'])
    expect(missionPreviewParagraphs('<p>Hi</p><script>alert(1)')).to.deep.equal(['Hi'])
  })

  it('decodes entities as text', () => {
    expect(missionPreviewParagraphs('<p>let&#39;s &amp; go&nbsp;&lt;b&gt;</p>')).to.deep.equal([
      "let's & go <b>",
    ])
  })

  it('handles an empty description', () => {
    expect(missionPreviewParagraphs('')).to.deep.equal([])
  })
})
