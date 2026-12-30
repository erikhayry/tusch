Feature: Versions, removing and restoring in the Redraw box

  @REQ-803-1
  Scenario Outline: The Redraw box offers to make a missing version
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "Portrait and landscape"
    When I open Redraw on panel 1
    Then it offers "<button>"
    When I press it
    Then panel 1 has both versions

    Examples:
      | made as        | button                 |
      | Portrait only  | Create landscape image |
      | Landscape only | Create portrait image  |

  @REQ-803-2
  Scenario Outline: Either version can be removed alone from the Redraw box
    Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open Redraw on panel 1 and remove the <removed> image and confirm
    Then panel 1 keeps its <kept> image only, and the <removed> file is deleted

    Examples:
      | removed   | kept      |
      | landscape | portrait  |
      | portrait  | landscape |

  @REQ-1080-1
  Scenario: A missing version that can't be made leaves the other as it was
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Portrait only" image and the comic is now "Portrait and landscape"
    When I create its landscape image and it fails
    Then the status bar says "Couldn't generate the image", and panel 1 keeps the same portrait image

  @REQ-1080-2
  Scenario: Redrawing the cover starts from the current one
    Given I made a comic from the article "https://example.com/article"
    When I redraw the cover with "Redraw current" on and the instruction "Make it night"
    Then the image request has the current cover and the instruction

  @REQ-803-3
  Scenario: The image can be removed from the Redraw box
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open Redraw on panel 1 and press "Remove image" and confirm
    Then panel 1 has no image, and focus is on "Next"

  @REQ-803-4
  Scenario: Restore previous is in the Redraw box
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1 twice
    When I open Redraw on panel 1 and press "Restore previous"
    Then panel 1 shows its earlier image, and focus is on "Next"

  @REQ-803-5
  Scenario: The cover is redrawn from the same box
    Given I made a comic from the article "https://example.com/article"
    When I select the cover and press "Redraw" in the bottom bar
    Then a "Redraw cover" box opens with "What should change?", "Redraw current" switched on, "Upload", "Remove image" and a "Redraw" button
    When I redraw it with the instruction "Make it night"
    Then the cover shows the new image, and the box offers "Restore previous"
