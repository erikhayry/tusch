Feature: Characters on the comic page

  @REQ-472-1
  Scenario: Each character is a card of small, same-size thumbnails
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the comic page at 1280 px
    Then each character is a card with its name, "Appears in 2 panels" and one thumbnail for each of those panels
    And every thumbnail is the same small square, with its panel number under it

  @REQ-472-2
  Scenario: A thumbnail opens the crop in a dialog
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the comic page at 1280 px and activate the first character's thumbnail for panel 1
    Then a dialog shows the panel image with the crop marked, the full-body crop, a link to panel 1 and a "Fix crop" button
    And Escape closes it and focus is back on the thumbnail

  @REQ-472-3
  Scenario: A panel without a stored crop shows a placeholder with its action
    Given my browser stores an example comic from an earlier visit whose crops were never made
    When I open the comic page at 1280 px
    Then each character's thumbnail for such a panel says "No crop yet" and offers to preview the crop

  @REQ-497-1
  Scenario: Saying a crop is not the character asks first
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the comic page at 1280 px and activate the first character's thumbnail for panel 1
    And I press "This is not <name>" and then "Cancel"
    Then the dialog still shows the crop and the card still says "Appears in 2 panels"

  @REQ-497-2
  Scenario: Removing a wrong mark removes that panel from the character's card
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I say the first character's crop in panel 1 is not them and confirm with "Yes, remove"
    Then the dialog closes and the character's card says "Appears in 1 panel" with only the thumbnail for panel 2
    And the change is still there after I reload the page

  @REQ-497-3
  Scenario: Removing the last mark leaves the card empty
    Given I made a comic from the article "https://example.com/article"
    And only its first panel has an image
    When I say the first character's crop in panel 1 is not them and confirm with "Yes, remove"
    Then the character's card says "No images yet"

  @REQ-497-4
  Scenario: A removed mark no longer shows next to the character's lines
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I say the first character's crop in panel 1 is not them and confirm with "Yes, remove"
    And I open panel 1
    Then the character's lines in that panel show no head image

  @REQ-497-5
  Scenario: A removed mark is no longer offered as a reference
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I say the first character's crop in panel 1 is not them and confirm with "Yes, remove"
    And I open panel 3 to make its image
    Then the reference images for the first character offer panel 2 but not panel 1
