Feature: Editing a page on the canvas

  From 48em a page is edited on the canvas: its text in place and in the right panel, and its
  images from the right panel, while page edit mode stays a phone's until row 19 (#800).

  @REQ-800-1
  Scenario: A caption on the canvas is edited in place
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen
    And I press panel 1's first caption on the canvas, type "The harbour wakes." and press Enter
    Then the canvas shows "The harbour wakes." as panel 1's first caption, with focus on it
    And panel 1's first caption is still "The harbour wakes." after a reload

  @REQ-800-2
  Scenario: The right panel lists the selected panel's text as editable lines
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1 on the canvas
    And I edit line 1 in the right panel to "Over here!"
    Then the canvas shows "Over here!" as panel 1's first line

  @REQ-720-3
  Scenario: The selected panel's image is made from its image controls in the right panel
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1 on the canvas
    And I make its image from its image controls in the right panel
    Then panel 1 on the canvas shows its new image

  @REQ-800-3
  Scenario: An image keeps being made while I select other panels and pages
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1 on the canvas and start its image while the AI is still working
    And I select page 2 and then the cover
    Then the request is still running, and the canvas and the Pages list mark panel 1 as being drawn
    When the AI answers
    Then panel 1 on the canvas shows its new image

  @REQ-800-4
  Scenario: A page's address on a wide screen has no page edit mode
    Given I made a comic from the article "https://example.com/article"
    When I open its page 1 by its address on a 1280 px wide screen
    Then the canvas shows page 1 in view, and page edit mode doesn't open
