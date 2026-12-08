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
