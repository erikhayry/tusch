Feature: Draw, not Redraw, where there is nothing to redraw

  @REQ-1059-1
  Scenario: The bottom bar says "Draw" on a Landscape tab with no landscape
    Given I made a Pages comic from the article "https://example.com/article"
    And I drew panel 1's portrait and closed the "Portrait drawn" box
    When I open panel 1 and choose "Landscape"
    Then the bottom bar offers "Draw" and "Add panel"
    When I press "Draw"
    Then panel 1's box opens, with focus in "What should change?"

  @REQ-1059-2
  Scenario: The Draw box on a Portrait tab with no portrait says "Draw"
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Pages"
    And I switched off "Ask before drawing" in Settings, opened over the comic
    And I switched off "Check after drawing" in Settings, opened over the comic
    And I open panel 1 and add its image while the portrait image fails
    When I open panel 1 and choose "Portrait"
    And I press "Draw" under the picture
    Then the box is titled "Draw panel 1" and its button says "Draw"
