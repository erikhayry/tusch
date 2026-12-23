Feature: The Redraw box

  @REQ-802-1
  Scenario: Redraw opens a box beside the panel
    Given I made a comic from the article "https://example.com/article"
    And I generated images for panels 1 and 2
    When I select panel 2 and press "Redraw" in the bottom bar
    Then a "Redraw panel 2" box opens beside the page without covering panel 2, with focus in "What should change?"
    And it has "Redraw current" switched on, "Attach a photo", "Upload", the character references and a "Next" button
    When I press Escape
    Then the box closes and focus is back on "Redraw"

  @REQ-802-2
  Scenario: Redraw current sends the current image as the starting point
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I redraw panel 1 with the instruction "Make it rain harder"
    Then the image request has the current image and the instruction, and panel 1 shows the new image

  @REQ-802-3
  Scenario: With Redraw current off, the AI draws anew from the scene
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I turn off "Redraw current" and redraw panel 1
    Then the image request has no current image, and panel 1 shows the new image

  @REQ-802-4
  Scenario: A panel without an image is drawn, not redrawn
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1, which has no image, and press "Draw" in the bottom bar
    Then a "Draw panel 1" box opens with no "Redraw current" and a "Next" button

  @REQ-802-5
  Scenario: On a phone the box is a sheet that gives focus back
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on its first panel on a phone
    Then it is a sheet along the bottom of the screen, below the image
    When I close the sheet
    Then focus is back on the button that opened it

  @REQ-947-1
  Scenario: On a phone, opening Draw leaves the page where it was
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel on a phone and it is in view
    And I open Draw on it
    Then the page has not moved
    And panel 1's picture is above the sheet

  @REQ-983-1
  Scenario: Drawing a panel's first image starts from its scene
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1, which has no image, and press "Draw" in the bottom bar
    Then the box shows panel 1's scene and asks if there is anything to add, not what should change

  @REQ-983-2
  Scenario: The cover's first drawing says what it is drawn from
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I select the cover, which has no image, and press "Draw" in the bottom bar
    Then the box says what the cover is drawn from and asks if there is anything to add

  @REQ-983-3
  Scenario: Removing the image changes what the box asks
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open Redraw on panel 1 and press "Remove image" and confirm
    Then the box shows panel 1's scene and asks if there is anything to add, not what should change

  @REQ-1004-1
  Scenario Outline: Draw brings its panel into view and opens beside it
    Given I made a <kind> from the article "https://example.com/article"
    When I select panel 1, scroll the canvas to its end and press "Draw" in the bottom bar
    Then panel 1 is in view on the canvas, with the "Draw panel 1" box right beside it

    Examples:
      | kind        |
      | comic       |
      | Pages comic |
