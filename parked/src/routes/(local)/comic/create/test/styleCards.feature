Feature: Choosing a comic style

  @REQ-344-2
  Scenario: The Custom card shows an empty frame where the picture would be
    When I open the "Create New Comic" page
    Then the "Custom" card shows an empty bordered 4:3 frame instead of a picture, which a screen reader skips
    And its name lines up with "Stained glass"'s
