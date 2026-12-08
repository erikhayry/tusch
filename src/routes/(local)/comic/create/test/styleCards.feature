Feature: Choosing a comic style

  @REQ-481-1
  Scenario: The style cards stack one per row on a narrow screen
    When I open the "Create New Comic" page on a 320 px wide screen, then on a 767 px wide screen
    Then the eleven comic styles are shown one per row, in order, each as wide as the form
    And the page doesn't scroll sideways

  @REQ-306-2
  Scenario: The style cards sit three per row on a wide screen
    When I open the "Create New Comic" page on a 768 px wide screen, then on a 1280 px wide screen
    Then the eleven comic styles are shown in rows of 3, 3, 3 and 2, each row filling the form's width
