Feature: The workspace on a phone

  Below 48em the workspace is three tabs, Pages, Panel and Cast, and Generate is a sheet at
  the bottom of the screen (#650).

  @REQ-650-1
  Scenario: Switching tabs keeps the panel I picked
    Given I made a comic from the article "https://example.com/article"
    When I open its second panel on a phone
    And I switch to the "Pages" tab, then "Cast", then back to "Panel"
    Then the stage still shows panel 2

  @REQ-650-2
  Scenario: A running image shows on the Pages tab
    Given I made a comic from the article "https://example.com/article"
    When I start an image for its first panel on a phone and switch to the "Pages" tab while it runs
    Then the activity card with "Cancel generation" shows above the storyboard
