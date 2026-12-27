Feature: The Landscape tab of a panel with no landscape

  @REQ-1057-1
  Scenario: A tab with no image says "Draw"
    Given I made a Pages comic from the article "https://example.com/article"
    And I drew panel 1's portrait and closed the "Portrait drawn" box
    When I open panel 1 and choose "Landscape"
    Then the heading over the picture and the button under "No landscape image yet" say "Draw"
    When I choose "Portrait"
    Then the heading over the picture and the button under it say "Redraw"

  @REQ-1057-2
  Scenario: Draw on the Landscape tab draws the landscape from the portrait
    Given I made a Pages comic from the article "https://example.com/article"
    And I drew panel 1's portrait and closed the "Portrait drawn" box
    When I open panel 1, choose "Landscape" and press "Draw"
    Then panel 1's landscape is drawn from its portrait, which is saved as approved
    And the heading over the picture and the button under it say "Redraw"
