Feature: A new episode in the New comic dialog

  @REQ-791-1
  Scenario: Closing New comic returns to the comic, and an image being made goes on
    Given I made a comic from the article "https://example.com/article"
    And panel 1's image is being made
    When I open New episode from its comic page and close it
    Then I am back on the comic where I opened it, and panel 1's image is still being made until it appears

  @REQ-791-2
  Scenario: My library offers a new episode, and I pick the comic
    Given I made a comic from the article "https://example.com/article"
    And I made a second comic, titled "The Captain", from a story
    When I choose "New episode" from my library's ways to start
    Then the "New comic" dialog opens on "New episode", asking "Characters from" with my comics, the newest first
    When I choose "The Captain" in "Characters from"
    Then it shows the characters of "The Captain"
    And making the comic adds it to the stack of "The Captain"

  @REQ-791-3
  Scenario: A new episode needs a comic first
    Given I have never used the app
    When I open my library and choose "New episode" from the ways to start
    Then it says "Make a comic first. A new episode takes its characters." and "Create comic" can't make anything

  @REQ-1094-1
  Scenario: A long title doesn't push the list of comics off a phone
    Given my library has "The Lost Map" and a comic whose title is one word of 60 letters
    When I open New comic on "New episode" on a 320 px wide screen and open "Characters from"
    Then the whole list is inside the screen
    And both titles are shown whole, the long one on more than one line
