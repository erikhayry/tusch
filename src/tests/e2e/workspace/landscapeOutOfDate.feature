Feature: A landscape whose portrait was redrawn is out of date

  Background:
    Given I made a Pages comic from the article "https://example.com/article"
    And I generated an image for panel 1

  @REQ-883-1
  Scenario: Redrawing the portrait keeps the landscape and marks it out of date
    When I redraw panel 1 with "A sunny day"
    Then panel 1 has a new portrait and the landscape it had
    And the "Portrait drawn" box says the landscape is now out of date
    And panel 1 is marked "Landscape out of date" on the canvas, in the Pages list and under its image

  @REQ-883-2
  Scenario: Redraw landscape to match draws it from the new portrait
    When I redraw panel 1 with "A sunny day"
    And I press "Close" in the "Portrait drawn" box
    And I ask for the landscape to be redrawn to match
    Then the landscape is drawn again from the new portrait, and nothing marks panel 1 as out of date

  @REQ-883-3
  Scenario: The landscape is never redrawn by itself
    When I redraw panel 1 with "A sunny day"
    And I press "Approve portrait" in the "Portrait drawn" box
    Then no landscape was asked for, and panel 1 is still marked "Landscape out of date"

  @REQ-883-4
  Scenario: The mark survives a reload
    When I redraw panel 1 with "A sunny day"
    And I press "Close" in the "Portrait drawn" box
    And I reload the comic page
    Then panel 1 is marked "Landscape out of date" on the canvas, in the Pages list and under its image

  @REQ-883-5
  Scenario: The Reader shows an out-of-date landscape until it is redrawn
    When I redraw panel 1 with "A sunny day"
    And I press "Close" in the "Portrait drawn" box
    And I open the viewer on a landscape screen
    Then panel 1 shows its landscape image, from a picture
