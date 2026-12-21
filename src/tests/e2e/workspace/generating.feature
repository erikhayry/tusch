Feature: The activity card while a panel image is made

  @REQ-301-3
  Scenario: Cancel generation aborts the request and keeps the panel as it was
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has an image
    When I open panel 1 and press "Redraw" while the AI is still working
    And I press "Cancel generation" in the activity card
    Then the card closes and the browser aborted the request
    And panel 1 is as it was, with no error and nothing to restore, also after a reload

  @REQ-301-4
  Scenario: Leaving the comic aborts the generation, and moving between panels doesn't
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has an image
    When I open panel 1 and press "Redraw" while the AI is still working
    And I move to panel 2
    Then the request is still running, and the storyboard marks panel 1 as being drawn
    When I go to my library
    Then my library opens with no prompt, and the browser aborted the request
    And panel 1 is as it was, with no error and nothing to restore, also after a reload

  @REQ-301-5
  Scenario: Screen readers hear one announcement, not the timer
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has an image
    When I open panel 1 and press "Redraw" while the AI is still working
    Then "Generating image. This can take a couple of minutes." is in a live region once, and the timer ticks outside any live region

  @REQ-447-6
  Scenario: An unusable AI response shows a friendly message and details in the card
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and the AI returns no image
    Then the activity card shows "The AI didn't return an image. Try again." and a collapsed "Show details" with the technical message

  @REQ-468-4
  Scenario: A disabled button keeps the default cursor
    Given I made a comic from the article "https://example.com/article"
    And panel 1's image is being made
    When I move to panel 2
    Then its "Draw" button is disabled, says why, and shows the default cursor
