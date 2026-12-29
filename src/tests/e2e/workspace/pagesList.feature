Feature: The Pages list

  @REQ-1079-1
  Scenario: A page folds shut and open
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I press "Page 1" in the Pages list
    Then page 1's panels are hidden in the list, its layout still shows, and the other pages stay open
    When I press "Page 1" again
    Then page 1's panels show again

  @REQ-1079-2
  Scenario: Folded pages are remembered for each comic
    Given I made two Pages comics from the article "https://example.com/article"
    And I folded page 1 of the first comic
    When I reload it
    Then page 1 is still folded
    When I open the second comic
    Then all its pages are open
