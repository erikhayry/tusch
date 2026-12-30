Feature: What the Reader shows

  @REQ-87-2
  Scenario: The viewer shows the comic as a reader sees it
    Given I made a comic with a cover and an image for its first panel
    When I open the viewer
    Then the comic's title is its only h1, over the cover
    And every panel follows in order, with a hidden "Panel <n>" heading, its captions and its dialogue
    And panel 1 shows its image
    And a comic with an empty title reads "Untitled comic" in the viewer

  @REQ-87-4
  Scenario Outline: The viewer handles panels without an image and comics without panels
    Given I made <comic> from the article "https://example.com/article"
    When I open the viewer
    Then <result>

    Examples:
      | comic                                                  | result                                                                                         |
      | a comic with a cover and an image for its first panel | panel 2 shows its heading, captions and dialogue over a placeholder frame, and no image       |
      | a comic without a cover or panel images                | every panel shows its heading, captions and dialogue over a placeholder frame, and no image   |
      | a comic whose panels I all deleted                     | only the title and the cover show, with no panel headings                                     |

  @REQ-283-1
  Scenario Outline: Viewer captions and dialogue are boxes over the panel image
    Given I made a comic with a cover and an image for its first panel
    And panel 1 has <text>
    When I open the viewer
    Then <placement>

    Examples:
      | text                  | placement                                                                  |
      | only captions         | the captions sit as boxes over the top-left of panel 1's image                |
      | only dialogue         | the speech boxes sit over the bottom half of panel 1's image               |
      | captions and dialogue | the captions sit above every speech box, all over panel 1's image          |

  @REQ-283-2
  Scenario: Viewer panels without an image show boxes below the heading
    Given I made a comic with a cover and an image for its first panel
    When I open the viewer
    Then panel 2 shows its captions and then its dialogue, in reading order, over a placeholder frame, and no image

  @REQ-283-3
  Scenario: Viewer speech boxes label the speaker in bold
    Given I made a comic with a cover and an image for its first panel
    And a line of panel 1 is spoken by a character who is no longer in the comic
    When I open the viewer
    Then each speech box of a known character starts with the name in bold, with no head crop
    And the line of the missing character shows its text alone

  @REQ-283-5
  Scenario: The viewer's cover is full width with the title as an inverted caption on it
    Given I made a comic with a cover and an image for its first panel
    When I open the viewer
    Then the cover is shaped like a panel, with space below it before the first panel
    And the title is a box over the top-left of the cover, in the caption box's colours swapped
    When the comic has no cover and I open the viewer again
    Then the title box is over a cover-coloured placeholder frame, before the first panel

  @REQ-87-1
  Scenario: The workspace links to the Reader and the Reader links back
    Given I made a comic with a cover and an image for its first panel
    When I open its comic page
    Then it has a "Read" link above the right panel, and a "Library" link in the left panel
    When I follow "Read"
    Then the Reader opens, with a "Back to editing" link in its bar and another on its end card
    When I follow "Back to editing" in the Reader's bar
    Then I'm back in its workspace

  @REQ-87-3
  Scenario: The viewer shows no editing data or controls
    Given I made a comic with a cover and an image for its first panel
    When I open the viewer
    Then it has no form, and no button but "Download"
    And it shows no visual descriptions, character looks, style, source, story, character list, setting or head crops

  @REQ-88-1
  Scenario Outline: The Reader's "Download" saves one .html file named after the comic
    Given I made a comic titled "<title>"
    When I open the viewer
    Then its bar and its end card each have "Download", and the viewer has no form and no button but "Download"
    And both save the same file, "<file>"

    Examples:
      | title                   | file                       |
      | My comic                | My comic.html              |
      |                         | Untitled comic.html        |
      | Who? A/B: "x" <y> \|z\| | Who- A-B- -x- -y- -z-.html |

  @REQ-88-2
  Scenario: The downloaded file is self-contained
    Given I made a comic with a cover and an image for its first panel
    When I download it and open the file with no network
    Then the file shows the title and every panel with its heading, captions and dialogue
    And its images are embedded as data URLs and its CSS is inlined
    And it has no script, form, button, link or editing data
    And it follows the colour scheme of whoever opens it
    And an example comic from an earlier visit downloads with its bundled images embedded

  @REQ-88-3
  Scenario Outline: The downloaded file switches between image variants
    Given I made a comic from the article "https://example.com/article"
    And its format is "<format>"
    And I created the first panel's image
    When I download it and open the file with no network
    Then panel 1 shows the <landscape> image on a landscape screen and the <portrait> image on a portrait one

    Examples:
      | format                        | landscape | portrait  |
      | Pages                         | landscape | portrait  |
      | Panels                        | portrait  | portrait  |
      | Landscape only, saved earlier | landscape | landscape |

  @REQ-88-4
  Scenario: A missing image file is exported without an image
    Given I made a comic with a cover and an image for its first panel
    And the browser has lost its image files
    When I download it and open the file with no network
    Then the file shows the title and every panel with its heading, captions and dialogue
    And it has no image
