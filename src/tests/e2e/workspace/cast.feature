Feature: The Cast tab

  @REQ-472-1
  Scenario: Each character is a card of small, same-size thumbnails
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I open the comic page at 1280 px
    Then each character is a card with its name, "Appears in 2 panels" and one thumbnail for each of those panels
    And every thumbnail is the same small square, with its panel number under it

  @REQ-297-3
  Scenario: A character shows how many panels it appears in
    Given I made a comic from the article "https://example.com/article"
    Then on its comic page each character says "Appears in 0 panels", as many as its thumbnails
    Given I generated an image for panel 1
    Then on its comic page each character says "Appears in 1 panel", as many as its thumbnails
    Given I generated an image for panel 2
    Then on its comic page each character says "Appears in 2 panels", as many as its thumbnails

  @REQ-014
  Scenario: Characters show the panels they appear in, and preview a crop not stored yet
    Given my browser stores an example comic from an earlier visit whose crops were never made
    When I open the comic page at 1280 px
    Then each character has a thumbnail for each panel it appears in, and previewing it shows the crop from the panel image

  @REQ-472-3
  Scenario: A panel without a stored crop shows a preview
    Given my browser stores an example comic from an earlier visit whose crops were never made
    When I open the comic page at 1280 px
    Then each character's crop for such a panel has a dashed border and the label "Preview"

  @REQ-047
  Scenario: Deleting a panel removes its character images
    Given I made a comic from the article "https://example.com/article"
    And its first two panels have an image
    When I delete panel 1 on the comic's page
    Then the characters stay, without their images from panel 1 or those images' files
    And the panel image's file is gone
    And their images and files from panel 2 are kept
    And after a reload the images from panel 1 are still gone
