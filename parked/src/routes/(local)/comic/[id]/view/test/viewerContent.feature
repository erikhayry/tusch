Feature: What the viewer and the downloaded file show

  @REQ-88-1
  Scenario Outline: The viewer's "Download comic" links save one .html file named after the comic
    Given I made a comic titled "<title>"
    When I open the viewer
    Then it has a "Download comic" link in its header and another in its ending block, and still no form and no button but "Theme"
    And both save the same file, "<file>"

    Examples:
      | title                    | file                          |
      | My comic                 | My comic.html                 |
      |                          | Untitled comic.html           |
      | Who? A/B: "x" <y> \|z\|  | Who- A-B- -x- -y- -z-.html    |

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
    And I set its image format to "<format>"
    And I created the first panel's image
    When I download it and open the file with no network
    Then panel 1 shows the <landscape> image on a landscape screen and the <portrait> image on a portrait one

    Examples:
      | format                | landscape | portrait  |
      | Portrait and landscape | landscape | portrait  |
      | Portrait only          | portrait  | portrait  |
      | Landscape only         | landscape | landscape |

  @REQ-88-4
  Scenario: A missing image file is exported without an image
    Given I made a comic with a cover and an image for its first panel
    And the browser has lost its image files
    When I download it and open the file with no network
    Then the file shows the title and every panel with its heading, captions and dialogue
    And it has no image
